import { sanitizeEmailHtml } from './sanitize-email-html';

describe('sanitizeEmailHtml', () => {
  it('quita scripts, iframes y manejadores de eventos', () => {
    const result = sanitizeEmailHtml(
      '<html><body><p onclick="alert(1)">Hola</p><script>alert(1)</script><iframe src="https://x.co"></iframe></body></html>',
    );
    expect(result).toContain('<p>Hola</p>');
    expect(result).not.toContain('script');
    expect(result).not.toContain('iframe');
    expect(result).not.toContain('onclick');
  });

  it('conserva HTML de correo con estilos inline e imágenes', () => {
    const result = sanitizeEmailHtml(
      '<table cellpadding="0" style="background-color:#f5f5f5"><tr><td style="padding:12px"><img src="https://x.co/logo.png" alt="Logo" width="120"><a href="https://x.co" style="color:#055114">Ir</a></td></tr></table>',
    );
    expect(result).toContain('background-color:#f5f5f5');
    expect(result).toContain('https://x.co/logo.png');
    expect(result).toContain('href="https://x.co"');
  });

  it('descarta enlaces javascript:', () => {
    const result = sanitizeEmailHtml('<a href="javascript:alert(1)">malo</a>');
    expect(result).not.toContain('javascript:');
    expect(result).toContain('malo');
  });
});
