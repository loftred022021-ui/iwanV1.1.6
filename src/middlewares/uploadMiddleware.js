const multer = require('multer');
const path = require('path');
const fs = require('fs');

const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];
const ALLOWED_MIMETYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const ALLOWED_MEDIA_EXTENSIONS = [...ALLOWED_EXTENSIONS, '.ico', '.svg'];
const ALLOWED_MEDIA_MIMETYPES = [
    ...ALLOWED_MIMETYPES,
    'image/x-icon',
    'image/vnd.microsoft.icon',
    'image/ico',
    'icon/ico',
    'image/svg+xml'
];

function createDiskUpload(allowedExtensions, allowedMimetypes, errLabel) {
    const diskStorage = multer.diskStorage({
        destination: function(req, file, cb) {
            cb(null, path.join(__dirname, '../../images'));
        },
        filename: function(req, file, cb) {
            const ext = path.extname(file.originalname).toLowerCase();
            if (!allowedExtensions.includes(ext)) {
                const err = new Error('امتداد الملف غير مسموح');
                err.code = 'INVALID_FILE_TYPE';
                return cb(err);
            }
            cb(null, Date.now() + '-' + Math.round(Math.random() * 1E9) + ext);
        }
    });

    return multer({
        storage: diskStorage,
        limits: { fileSize: 5 * 1024 * 1024, files: 1 },
        fileFilter: (req, file, cb) => {
            if (!file || !file.originalname || !file.mimetype) {
                const err = new Error('Only image files are allowed.');
                err.code = 'INVALID_FILE_TYPE';
                return cb(err, false);
            }

            const ext = path.extname(file.originalname).toLowerCase();
            const mime = file.mimetype.toLowerCase();
            const mimeOk = allowedMimetypes.includes(mime) || (ext === '.ico' && mime === 'application/octet-stream');
            if (!allowedExtensions.includes(ext) || !mimeOk) {
                const err = new Error(`Only image files are allowed. Allowed extensions: ${errLabel}`);
                err.code = 'INVALID_FILE_TYPE';
                return cb(err, false);
            }

            cb(null, true);
        }
    });
}

const upload = createDiskUpload(ALLOWED_EXTENSIONS, ALLOWED_MIMETYPES, 'JPG, PNG, WEBP, GIF');
const uploadMedia = createDiskUpload(ALLOWED_MEDIA_EXTENSIONS, ALLOWED_MEDIA_MIMETYPES, 'JPG, PNG, WEBP, GIF, ICO, SVG');

/**
 * Validate SVG text to ensure it is a genuine SVG image without active script payloads.
 */
function isSafeSvgContent(text) {
    if (typeof text !== 'string') return false;
    const trimmed = text.replace(/^\uFEFF/, '').trim();
    if (!/^(?:<\?xml[^>]*\?>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(trimmed)) {
        return false;
    }
    const lower = trimmed.toLowerCase();
    const forbiddenPatterns = [
        /<script[\s>]/i,
        /<foreignobject[\s>]/i,
        /<iframe[\s>]/i,
        /<object[\s>]/i,
        /<embed[\s>]/i,
        /\son[a-z]+\s*=/i,
        /javascript\s*:/i,
        /vbscript\s*:/i,
        /data\s*:\s*text\/html/i
    ];
    return !forbiddenPatterns.some(re => re.test(lower));
}

/**
 * Verify Magic Bytes (File Signatures) for uploaded image files
 */
async function verifyMagicBytes(filePath) {
    let fileHandle;
    try {
        fileHandle = await fs.promises.open(filePath, 'r');
        const buffer = Buffer.alloc(16);
        const { bytesRead } = await fileHandle.read(buffer, 0, 16, 0);

        if (bytesRead < 4) {
            return null;
        }

        // JPEG: FF D8 FF
        if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
            return 'jpeg';
        }

        // PNG: 89 50 4E 47 0D 0A 1A 0A
        if (bytesRead >= 8 &&
            buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47 &&
            buffer[4] === 0x0D && buffer[5] === 0x0A && buffer[6] === 0x1A && buffer[7] === 0x0A) {
            return 'png';
        }

        // GIF: 47 49 46 38 ('GIF8')
        if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) {
            return 'gif';
        }

        // WebP: RIFF....WEBP (52 49 46 46 .... 57 45 42 50)
        if (bytesRead >= 12 &&
            buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46 &&
            buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50) {
            return 'webp';
        }

        // ICO: 00 00 01 00 (Windows Icon header)
        if (buffer[0] === 0x00 && buffer[1] === 0x00 && buffer[2] === 0x01 && buffer[3] === 0x00) {
            return 'ico';
        }

        // SVG: UTF-8 text starting with <svg or <?xml ... <svg
        const textPrefix = buffer.slice(0, bytesRead).toString('utf8').replace(/^\uFEFF/, '').trimStart().toLowerCase();
        if (textPrefix.startsWith('<svg') || textPrefix.startsWith('<?xml') || textPrefix.startsWith('<!--')) {
            const fullText = await fs.promises.readFile(filePath, 'utf8');
            if (isSafeSvgContent(fullText)) {
                return 'svg';
            }
        }

        return null;
    } catch (err) {
        console.error('Error verifying magic bytes:', err);
        return null;
    } finally {
        if (fileHandle) {
            await fileHandle.close().catch(() => {});
        }
    }
}

function createImageValidator({ allowIcons = false } = {}) {
    return async function validateUpload(req, res, next) {
        if (!req.file) {
            return next();
        }

        const detectedType = await verifyMagicBytes(req.file.path);
        const allowedDetectedTypes = allowIcons
            ? ['jpeg', 'png', 'gif', 'webp', 'ico', 'svg']
            : ['jpeg', 'png', 'gif', 'webp'];

        if (!detectedType || !allowedDetectedTypes.includes(detectedType)) {
            await fs.promises.unlink(req.file.path).catch(() => {});
            delete req.file;
            return res.status(400).json({
                error: 'محتوى الملف غير صالح أو لا يطابق نوع صورة معتمد',
                code: 'INVALID_FILE_TYPE'
            });
        }

        const ext = path.extname(req.file.filename).toLowerCase();
        const extMatch = (
            (detectedType === 'jpeg' && (ext === '.jpg' || ext === '.jpeg')) ||
            (detectedType === 'png' && ext === '.png') ||
            (detectedType === 'gif' && ext === '.gif') ||
            (detectedType === 'webp' && ext === '.webp') ||
            (allowIcons && detectedType === 'ico' && ext === '.ico') ||
            (allowIcons && detectedType === 'svg' && ext === '.svg')
        );

        if (!extMatch) {
            await fs.promises.unlink(req.file.path).catch(() => {});
            delete req.file;
            return res.status(400).json({
                error: 'امتداد الملف لا يطابق محتواه الفعلي',
                code: 'INVALID_FILE_TYPE'
            });
        }

        // Preserve vector .svg and binary .ico icons as-is without converting to WebP
        const isIconFormat = detectedType === 'ico' || detectedType === 'svg';
        if (isIconFormat) {
            req.file.mimetype = detectedType === 'svg' ? 'image/svg+xml' : 'image/x-icon';
        } else {
            // Convert raster images to WebP and resize to max-width 1000px using sharp.
            let sharp = null;
            try {
                sharp = require('sharp');
            } catch (loadError) {
                console.error('Sharp is not available, keeping original image:', loadError.message);
            }

            if (sharp) {
                const originalPath = req.file.path;
                const parsed = path.parse(originalPath);
                const webpFilename = `${parsed.name}.webp`;
                const webpPath = path.join(parsed.dir, webpFilename);

                try {
                    await sharp(originalPath)
                        .resize({ width: 1000, withoutEnlargement: true })
                        .webp({ quality: 82 })
                        .toFile(webpPath);
                } catch (sharpError) {
                    console.error('Image processing failed, upload rejected:', sharpError.message);
                    await fs.promises.unlink(originalPath).catch(() => {});
                    await fs.promises.unlink(webpPath).catch(() => {});
                    delete req.file;
                    return res.status(400).json({
                        error: 'تعذّرت معالجة الصورة، يرجى رفع صورة صالحة',
                        code: 'INVALID_IMAGE'
                    });
                }

                if (originalPath !== webpPath) {
                    await fs.promises.unlink(originalPath).catch(() => {});
                }

                req.file.path = webpPath;
                req.file.filename = webpFilename;
                req.file.mimetype = 'image/webp';
            }
        }

        try {
            const { processUploadedFile } = require('../utils/cloudStorage');
            await processUploadedFile(req.file);
        } catch (err) {
            console.error('Error in cloud storage processor:', err);
        }

        next();
    };
}

const validateUploadedImage = createImageValidator({ allowIcons: false });
const validateUploadedMedia = createImageValidator({ allowIcons: true });

module.exports = upload;
module.exports.upload = upload;
module.exports.uploadMedia = uploadMedia;
module.exports.validateUploadedImage = validateUploadedImage;
module.exports.validateUploadedMedia = validateUploadedMedia;
module.exports.verifyMagicBytes = verifyMagicBytes;
module.exports.isSafeSvgContent = isSafeSvgContent;
module.exports.ALLOWED_EXTENSIONS = ALLOWED_EXTENSIONS;
module.exports.ALLOWED_MIMETYPES = ALLOWED_MIMETYPES;
module.exports.ALLOWED_MEDIA_EXTENSIONS = ALLOWED_MEDIA_EXTENSIONS;
module.exports.ALLOWED_MEDIA_MIMETYPES = ALLOWED_MEDIA_MIMETYPES;
