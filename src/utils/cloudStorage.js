const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/**
 * Check if Cloud Storage is enabled via environment variables
 */
function getStorageProvider() {
    if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
        return 'cloudinary';
    }
    if (process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY) {
        return 's3';
    }
    return 'local';
}

/**
 * Upload file to Cloudinary using secure signed HTTPS REST API
 */
async function uploadToCloudinary(filePath, options = {}) {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    const folder = options.folder || process.env.CLOUDINARY_FOLDER || 'iwan';

    const timestamp = Math.floor(Date.now() / 1000);
    const paramsToSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = crypto.createHash('sha1').update(paramsToSign).digest('hex');

    const fileBuffer = await fs.promises.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const mimeMap = {
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.png': 'image/png',
        '.webp': 'image/webp',
        '.gif': 'image/gif',
        '.svg': 'image/svg+xml',
        '.ico': 'image/x-icon'
    };
    const mimeType = mimeMap[ext] || 'image/jpeg';
    const base64Data = `data:${mimeType};base64,${fileBuffer.toString('base64')}`;

    const payload = {
        file: base64Data,
        api_key: apiKey,
        timestamp: timestamp,
        folder: folder,
        signature: signature
    };

    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });

    if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error?.message || `Cloudinary upload failed with status ${response.status}`);
    }

    const data = await response.json();

    // Delete local temporary file after successful cloud upload
    await fs.promises.unlink(filePath).catch(() => {});

    return {
        url: data.secure_url || data.url,
        publicId: data.public_id,
        provider: 'cloudinary',
        bytes: data.bytes,
        format: data.format
    };
}

function signS3V4(key, value) {
    return crypto.createHmac('sha256', key).update(value).digest();
}

/**
 * Upload file to AWS S3 or S3-compatible storage (Cloudflare R2, MinIO, etc.) using SigV4.
 */
async function uploadToS3(filePath, options = {}) {
    const bucket = process.env.S3_BUCKET;
    const accessKeyId = process.env.S3_ACCESS_KEY_ID;
    const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
    const region = process.env.S3_REGION || 'auto';
    const rawEndpoint = (process.env.S3_ENDPOINT || '').replace(/\/+$/, '');
    const publicBaseUrl = (process.env.S3_PUBLIC_URL || '').replace(/\/+$/, '');
    const folder = (options.folder || process.env.S3_FOLDER || 'iwan').replace(/^\/+|\/+$/g, '');

    const ext = path.extname(filePath).toLowerCase();
    const mimeMap = {
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.png': 'image/png',
        '.webp': 'image/webp',
        '.gif': 'image/gif',
        '.svg': 'image/svg+xml',
        '.ico': 'image/x-icon'
    };
    const contentType = mimeMap[ext] || 'application/octet-stream';
    const fileName = path.basename(filePath);
    const objectKey = folder ? `${folder}/${fileName}` : fileName;
    const encodedKey = objectKey.split('/').map(encodeURIComponent).join('/');

    const endpointUrl = rawEndpoint
        ? `${rawEndpoint}/${encodeURIComponent(bucket)}/${encodedKey}`
        : `https://${bucket}.s3.${region}.amazonaws.com/${encodedKey}`;
    const parsedUrl = new URL(endpointUrl);

    const fileBuffer = await fs.promises.readFile(filePath);
    const payloadHash = crypto.createHash('sha256').update(fileBuffer).digest('hex');

    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;

    const canonicalHeaders = `host:${parsedUrl.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
    const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
    const canonicalRequest = [
        'PUT',
        parsedUrl.pathname,
        '',
        canonicalHeaders,
        signedHeaders,
        payloadHash
    ].join('\n');

    const canonicalHash = crypto.createHash('sha256').update(canonicalRequest).digest('hex');
    const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, canonicalHash].join('\n');

    const kDate = signS3V4(`AWS4${secretAccessKey}`, dateStamp);
    const kRegion = signS3V4(kDate, region);
    const kService = signS3V4(kRegion, 's3');
    const kSigning = signS3V4(kService, 'aws4_request');
    const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

    const authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    const response = await fetch(endpointUrl, {
        method: 'PUT',
        headers: {
            'Content-Type': contentType,
            'x-amz-date': amzDate,
            'x-amz-content-sha256': payloadHash,
            'Authorization': authorization
        },
        body: fileBuffer
    });

    if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`S3 upload failed with status ${response.status}${errText ? `: ${errText.slice(0, 160)}` : ''}`);
    }

    await fs.promises.unlink(filePath).catch(() => {});

    const url = publicBaseUrl
        ? `${publicBaseUrl}/${encodedKey}`
        : endpointUrl;

    return {
        url,
        key: objectKey,
        provider: 's3'
    };
}

/**
 * Process uploaded file from multer:
 * Uploads to Cloud Storage if configured, or keeps in local /images directory.
 */
async function processUploadedFile(file, options = {}) {
    if (!file) return null;

    // Convert raster images (excluding .webp, .svg, .ico) to WebP and scale to max width 1000px
    const currentExt = file.path ? path.extname(file.path).toLowerCase() : '';
    if (file.path && fs.existsSync(file.path) && ['.jpg', '.jpeg', '.png', '.gif'].includes(currentExt)) {
        try {
            const sharp = require('sharp');
            const parsed = path.parse(file.path);
            const webpFilename = `${parsed.name}.webp`;
            const webpPath = path.join(parsed.dir, webpFilename);

            await sharp(file.path)
                .resize({ width: 1000, withoutEnlargement: true })
                .webp({ quality: 82 })
                .toFile(webpPath);

            if (file.path !== webpPath) {
                await fs.promises.unlink(file.path).catch(() => {});
            }

            file.path = webpPath;
            file.filename = webpFilename;
            file.mimetype = 'image/webp';
        } catch (e) {
            // Keep original if sharp conversion fails
        }
    }

    const provider = getStorageProvider();

    if (provider === 'cloudinary') {
        try {
            const cloudResult = await uploadToCloudinary(file.path, options);
            file.url = cloudResult.url;
            file.storageProvider = 'cloudinary';
            return file.url;
        } catch (err) {
            console.error('⚠️ Cloudinary upload failed, falling back to local file:', err.message);
            file.url = `/images/${file.filename}`;
            file.storageProvider = 'local';
            return file.url;
        }
    }

    if (provider === 's3') {
        try {
            const s3Result = await uploadToS3(file.path, options);
            file.url = s3Result.url;
            file.storageProvider = 's3';
            return file.url;
        } catch (err) {
            console.error('⚠️ S3/R2 upload failed, falling back to local file:', err.message);
            file.url = `/images/${file.filename}`;
            file.storageProvider = 'local';
            return file.url;
        }
    }

    // Default Local Storage
    file.url = `/images/${file.filename}`;
    file.storageProvider = 'local';
    return file.url;
}

module.exports = {
    getStorageProvider,
    uploadToCloudinary,
    uploadToS3,
    processUploadedFile
};
