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
        <AnimatePresence>
            {isOpen && (
                <motion.div 
                    className={`drawer-overlay ${isWide ? 'is-wide' : ''}`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={onClose}
                >
                    <motion.div 
                        className={`drawer-content lcars-panel ${isWide ? 'wide' : ''}`}
                        initial={{ x: '100%', clipPath: 'inset(0 0 0 100%)' }}
                        animate={{ x: 0, clipPath: 'inset(0 0 0 0%)' }}
                        exit={{ x: '100%', clipPath: 'inset(0 0 0 100%)' }}
                        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="lcars-header-accent"></div>
                        <div className="drawer-header">
                            <div className="lcars-title-block">
                                <div className="lcars-bar-top"></div>
                                <h2>{title}</h2>
                            </div>
                            <button onClick={onClose} className="close-button">
                                <div className="lcars-btn-inner">CLOSE</div>
                            </button>
                        </div>
                        <div className="drawer-body">
                            {children}
                        </div>
                        <div className="lcars-footer-accent">
                            <div className="lcars-bar-bottom"></div>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default SideDrawer;