import type { KeyboardEvent } from "react";

/** Enter/Space activation for clickable non-button elements. */
export const onActivateKey = (fn: () => void) => (e: KeyboardEvent) => {
	if (e.target !== e.currentTarget) return;
	if (e.key === "Enter" || e.key === " ") {
		e.preventDefault();
		fn();
	}
};
