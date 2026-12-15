import sanitizeHtml from 'sanitize-html';

const allowedTags = sanitizeHtml.defaults.allowedTags.concat([
  'html',
  'head',
  'body',
  'meta',
  'title',
  'font',
  'center',
  'img',
]);

const baseAttributes = sanitizeHtml.defaults.allowedAttributes as Record<
  string,
  string[]
>;

export function sanitizeEmailHtml(value: string): string {
  return sanitizeHtml(value, {
    allowedTags,
    allowedAttributes: {
      ...baseAttributes,
      '*': [
        ...(baseAttributes['*'] ?? []),
        'style',
        'class',
        'id',
        'lang',
        'dir',
        'align',
        'valign',
        'width',
        'height',
        'bgcolor',
        'border',
        'cellpadding',
        'cellspacing',
        'role',
      ],
      meta: ['charset', 'name', 'content', 'http-equiv'],
      font: ['color', 'face', 'size'],
    },
    allowedSchemes: ['http', 'https', 'mailto', 'cid', 'data'],
    allowProtocolRelative: false,
  }).trim();
}
