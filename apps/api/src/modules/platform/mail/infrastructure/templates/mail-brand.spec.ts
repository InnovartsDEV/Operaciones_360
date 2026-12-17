import { formatFrom, parseBrandLogo } from './mail-brand';

describe('parseBrandLogo', () => {
  it('reads a base64 data URL as an inline image', () => {
    const logo = parseBrandLogo('data:image/jpeg;base64,/9j/4AAQ');
    expect(logo).toEqual(
      expect.objectContaining({
        kind: 'inline',
        contentType: 'image/jpeg',
        extension: 'jpg',
      }),
    );
  });

  it('keeps an https URL as a remote image', () => {
    expect(parseBrandLogo('https://cdn.example.com/logo.png')).toEqual({
      kind: 'url',
      url: 'https://cdn.example.com/logo.png',
    });
  });

  it.each([
    null,
    '',
    'http://insecure.example.com/logo.png',
    'data:image/svg+xml;base64,PHN2Zz4=',
    'data:text/html;base64,PGh0bWw+',
    'no es un logo',
  ])('ignores %p', (value) => {
    expect(parseBrandLogo(value)).toBeNull();
  });
});

describe('formatFrom', () => {
  it('puts the organization name on the configured address', () => {
    expect(formatFrom('no-reply@x.co', 'Gan Dynamic')).toBe(
      '"Gan Dynamic" <no-reply@x.co>',
    );
  });

  it('replaces a display name already in MAIL_FROM', () => {
    expect(formatFrom('Operations360 <no-reply@x.co>', 'Terew')).toBe(
      '"Terew" <no-reply@x.co>',
    );
  });

  it('strips quotes and line breaks from the name', () => {
    expect(formatFrom('no-reply@x.co', 'A "B"\r\nBcc: c@d.co')).toBe(
      '"A BBcc: c@d.co" <no-reply@x.co>',
    );
  });
});
