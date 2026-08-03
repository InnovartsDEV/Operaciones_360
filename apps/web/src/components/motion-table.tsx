import { motion } from 'motion/react';
import { TableBody, TableRow } from './ui/table';

/** Motion-enabled table primitives: body staggers, rows fadeUp. Mount-only. */
export const MotionTableBody = motion.create(TableBody);
export const MotionTableRow = motion.create(TableRow);
