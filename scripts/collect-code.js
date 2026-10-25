const fs = require('fs');
const path = require('path');

// المجلدات والملفات التي تريد استثنائها (مثل مكتبات node_modules)
const EXCLUDE_DIRS = ['node_modules', '.git', 'dist', 'build'];
const INCLUDE_EXTENSIONS = ['.html', '.js', '.vue', '.jsx', '.ts', '.json'];
const OUTPUT_FILE = 'project_code_for_review.txt';

let outputContent = `بصفتك خبيراً محترفاً في تجربة المستخدم (UX/UI Expert) ومتخصصاً في صياغة نصوص الواجهات (UX Writer).
يرجى مراجعة وتعديل نصوص الأزرار (Buttons)، الروابط (Links)، والنصوص المصغرة (Microcopy) في الأكواد التالية بناءً على معايير الـ CTA المباشر، الـ Accessibility (WCAG)، والإيجاز.
المخرجات المطلوبة: جدول يوضح [اسم الملف] -> [النص الحالي] -> [النص البديل] -> [السبب]، متبوعاً بالكود المحدث لكل ملف بشكل منفصل.

إليك ملفات المشروع:
\n\n`;

function readDirectory(dirPath) {
    const files = fs.readdirSync(dirPath);

    files.forEach(file => {
        const fullPath = path.join(dirPath, file);
        const stat = fs.statSync(fullPath);

        if (stat.isDirectory()) {
            if (!EXCLUDE_DIRS.includes(file)) {
                readDirectory(fullPath);
            }
        } else {
            const ext = path.extname(file);
            if (INCLUDE_EXTENSIONS.includes(ext)) {
                const content = fs.readFileSync(fullPath, 'utf8');
                outputContent += `=========================================\n`;
                outputContent += `اسم الملف: ${path.relative(process.cwd(), fullPath)}\n`;
                outputContent += `=========================================\n\n`;
                outputContent += `${content}\n\n`;
            }
        }
    });
}

// تشغيل السكربت
readDirectory(process.cwd());
fs.writeFileSync(OUTPUT_FILE, outputContent, 'utf8');
console.log(`✅ تم تجميع كافة الأكواد بنجاح في ملف: ${OUTPUT_FILE}`);
