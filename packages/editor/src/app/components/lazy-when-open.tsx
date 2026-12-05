import { type PropsWithChildren, Suspense, useState } from "react";

/**
 * Renders its children, which are lazy components, from the first time they are open. They stay mounted afterwards, so
 * closing animates and the component keeps its state.
 */
export function LazyWhenOpen({ open, children }: PropsWithChildren<{ open: boolean }>) {
    const [wasOpened, setWasOpened] = useState(open);
    if (open && !wasOpened) {setWasOpened(true);}
    return open || wasOpened ? <Suspense fallback={null}>{children}</Suspense> : null;
}
