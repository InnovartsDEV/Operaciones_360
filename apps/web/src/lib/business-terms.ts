import { businessTerms, type BusinessTerms } from '@repo/shared';
import { useHasModule } from './permissions';

export { businessTerms };
export type { BusinessTerms };

export function useBusinessTerms() {
    return businessTerms(useHasModule('WASTE'));
}
