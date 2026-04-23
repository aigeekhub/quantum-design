/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React from 'react';
import { motion, AnimatePresence } from 'motion/react';

interface SideDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    children?: React.ReactNode;
    isWide?: boolean;
}

const SideDrawer = ({ isOpen, onClose, title, children, isWide }: SideDrawerProps) => {
    return (
        <aside className={`detail-rail ${isOpen ? 'active' : ''} ${isWide ? 'is-wide' : ''}`}>
            <div className="close-detail" onClick={onClose} style={{ borderRadius: 0 }}>✕</div>
            <div className="detail-content">
                <div className="lcars-header-accent-small" style={{ marginBottom: '20px' }}>{title.toUpperCase()}</div>
                {children}
            </div>
        </aside>
    );
};

export default SideDrawer;