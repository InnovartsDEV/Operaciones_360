import { useAuthBranding } from '../lib/auth-branding';

export function usePasswordPolicy() {
    const { passwordMinLength } = useAuthBranding();
    return passwordMinLength;
}
