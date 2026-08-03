export const MAIL_PORT = Symbol('MAIL_PORT');

export interface MailPort {
  sendVerificationEmail(to: string, url: string): Promise<void>;
  sendResetPassword(to: string, url: string): Promise<void>;
  sendInvitationEmail(to: string, url: string): Promise<void>;
}
