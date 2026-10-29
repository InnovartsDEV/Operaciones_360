import { Blobatar } from '@blobatar/react';
import 'blobatar/motion.css';
import { cn } from '../lib/utils';

type UserBlobatarProps = {
    seed: string | undefined | null;
    label?: string;
    animate?: 'hover' | 'always';
    className?: string;
};

export function UserBlobatar({ seed, label, animate = 'always', className }: UserBlobatarProps) {
    return (
        <Blobatar
            name={seed?.trim() || '?'}
            animate={animate}
            title={label}
            className={cn('size-10! shrink-0', className)}
        />
    );
}
