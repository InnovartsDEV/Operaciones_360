const { writeFileSync } = require('node:fs');
const { join } = require('node:path');
const {
    SYSTEM_TEMPLATE_CATEGORIES,
    SYSTEM_TEMPLATES,
} = require('../dist/const/system-templates.js');

const catalog = {
    categories: Object.values(SYSTEM_TEMPLATE_CATEGORIES),
    templates: Object.values(SYSTEM_TEMPLATES).map(({ code, category, serie }) => ({
        code,
        category,
        serie,
    })),
};

writeFileSync(
    join(__dirname, '..', 'system-templates.json'),
    `${JSON.stringify(catalog, null, 4)}\n`,
);
