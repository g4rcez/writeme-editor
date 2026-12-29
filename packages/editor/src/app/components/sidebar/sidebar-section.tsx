import { CaretDownIcon } from "@phosphor-icons/react/dist/csr/CaretDown";
import { CaretRightIcon } from "@phosphor-icons/react/dist/csr/CaretRight";
import { type JSX, type ReactNode, useId } from "react";

export type SidebarSectionProps = {
    id: string;
    title: string;
    open: boolean;
    tabStop: boolean;
    onToggle: () => void;
    children: ReactNode;
};

/** A titled group that folds away, like "Workspace" and "Your teams" in Linear's sidebar. */
export function SidebarSection({ id, title, open, tabStop, onToggle, children }: SidebarSectionProps): JSX.Element {
    const bodyId = useId();
    const Caret = open ? CaretDownIcon : CaretRightIcon;
    return (
        <section aria-label={title} className="writeme-sidebar-section">
            <button
                type="button"
                data-sidebar-row={`section-${id}`}
                data-sidebar-section={id}
                aria-expanded={open}
                aria-controls={bodyId}
                tabIndex={tabStop ? 0 : -1}
                className="writeme-sidebar-section-title"
                onClick={onToggle}
            >
                <span>{title}</span>
                <Caret size={10} weight="bold" aria-hidden="true" />
            </button>
            <div id={bodyId} hidden={!open}>
                {children}
            </div>
        </section>
    );
}
