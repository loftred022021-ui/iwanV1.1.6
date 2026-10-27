/**
 * Build & Ensure All Responsive Product Image Variants (WebP & JPG)
 * Generates missing 800w, 400w, 200w, 150w variants for both WebP and JPG
 * using the existing high-resolution unbranded master product images in /images.
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const IMAGES_DIR = path.join(__dirname, '..', 'images');

const SIZES = [
    { suffix: '-800', width: 800, height: 800, webpQ: 84, jpgQ: 84 },
    { suffix: '-400', width: 400, height: 400, webpQ: 82, jpgQ: 82 },
    { suffix: '-200', width: 200, height: 200, webpQ: 80, jpgQ: 80 },
    { suffix: '-150', width: 150, height: 150, webpQ: 80, jpgQ: 80 }
];

async function run() {
    console.log('--- 🖼️ Auditing & Building Product Responsive Variants ---');
    const allFiles = fs.readdirSync(IMAGES_DIR);

    // Identify all unique master product base names (e.g. prod_summer_dress)
    const baseNames = new Set();
    for (const f of allFiles) {
        if (!f.startsWith('prod_')) continue;
        const clean = f.replace(/-(150|200|400|800)\.(jpe?g|png|webp)$/i, '').replace(/\.(jpe?g|png|webp)$/i, '');
        baseNames.add(clean);
    }

    console.log(`Found ${baseNames.size} distinct product image bases.`);
    let generatedCount = 0;

    for (const base of Array.from(baseNames).sort()) {
        const masterWebp = path.join(IMAGES_DIR, `${base}.webp`);
        const masterJpg = path.join(IMAGES_DIR, `${base}.jpg`);

        let sourceFile = null;
        if (fs.existsSync(masterWebp)) {
            sourceFile = masterWebp;
        } else if (fs.existsSync(masterJpg)) {
            sourceFile = masterJpg;
        } else {
            // Check if 800w variant exists to serve as master source
            const v800Webp = path.join(IMAGES_DIR, `${base}-800.webp`);
            const v800Jpg = path.join(IMAGES_DIR, `${base}-800.jpg`);
            if (fs.existsSync(v800Webp)) {
                fs.copyFileSync(v800Webp, masterWebp);
                sourceFile = masterWebp;
                generatedCount++;
                console.log(`  + Created master ${base}.webp from 800w WebP`);
            } else if (fs.existsSync(v800Jpg)) {
                fs.copyFileSync(v800Jpg, masterJpg);
                sourceFile = masterJpg;
                generatedCount++;
                console.log(`  + Created master ${base}.jpg from 800w JPG`);
            } else {
                console.warn(`⚠️ No master or 800w image found for ${base}`);
                continue;
            }
        }

        // If master JPG is missing, generate it from master WebP
        if (!fs.existsSync(masterJpg) && fs.existsSync(masterWebp)) {
            await sharp(masterWebp)
                .jpeg({ quality: 86, mozjpeg: true })
                .toFile(masterJpg);
            console.log(`  + Created master ${base}.jpg from master WebP`);
            generatedCount++;
        }

        // If master WebP is missing, generate it from master JPG
        if (!fs.existsSync(masterWebp) && fs.existsSync(masterJpg)) {
            await sharp(masterJpg)
                .webp({ quality: 86, effort: 4 })
                .toFile(masterWebp);
            console.log(`  + Created master ${base}.webp from master JPG`);
            generatedCount++;
        }

        // Now check & generate all 4 responsive sizes for both WebP and JPG
        for (const s of SIZES) {
            const targetWebp = path.join(IMAGES_DIR, `${base}${s.suffix}.webp`);
            const targetJpg = path.join(IMAGES_DIR, `${base}${s.suffix}.jpg`);

            if (!fs.existsSync(targetWebp)) {
                await sharp(sourceFile)
                    .resize(s.width, s.height, { fit: 'cover', position: 'center' })
                    .webp({ quality: s.webpQ, effort: 4 })
                    .toFile(targetWebp);
                console.log(`  + Generated ${base}${s.suffix}.webp (${s.width}x${s.height})`);
                generatedCount++;
            }

            if (!fs.existsSync(targetJpg)) {
                await sharp(sourceFile)
                    .resize(s.width, s.height, { fit: 'cover', position: 'center' })
                    .jpeg({ quality: s.jpgQ, mozjpeg: true })
                    .toFile(targetJpg);
                console.log(`  + Generated ${base}${s.suffix}.jpg (${s.width}x${s.height})`);
                generatedCount++;
            }
        }
    }

    console.log(`--- ✅ Responsive image audit complete: ${generatedCount} variants generated/verified. ---`);
}

if (require.main === module) {
    run().catch(err => {
        console.error('Image build error:', err);
        process.exit(1);
    });
}

module.exports = { run };
