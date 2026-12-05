import "./index.css";
import { isQuickNoteWindow } from "./lib/window-mode";

// quick note windows have their own entry, so they do not load the full app layout
void (isQuickNoteWindow ? import("./app/quick-entry") : import("./app/main-entry"));
