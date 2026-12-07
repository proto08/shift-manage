import { describe, expect, it } from "vitest";
import type { KeyboardEvent } from "react";
import { onActivateKey } from "#/lib/a11y";

const press = (key: string, onSelf = true) => {
	const el = {};
	let prevented = false;
	const event = {
		key,
		target: onSelf ? el : {},
		currentTarget: el,
		preventDefault: () => {
			prevented = true;
		},
	} as unknown as KeyboardEvent;
	return { event, prevented: () => prevented };
};

describe("onActivateKey", () => {
	it("activates on Enter and Space, preventing the default scroll", () => {
		for (const key of ["Enter", " "]) {
			let calls = 0;
			const k = press(key);
			onActivateKey(() => calls++)(k.event);
			expect(calls).toBe(1);
			expect(k.prevented()).toBe(true);
		}
	});

	it("ignores other keys and leaves their default behavior alone", () => {
		for (const key of ["a", "Tab", "Escape", "ArrowDown"]) {
			let calls = 0;
			const k = press(key);
			onActivateKey(() => calls++)(k.event);
			expect(calls).toBe(0);
			// Tab and typing must keep working
			expect(k.prevented()).toBe(false);
		}
	});

	it("ignores keys pressed on a nested control", () => {
		let calls = 0;
		const k = press("Enter", false);
		onActivateKey(() => calls++)(k.event);
		expect(calls).toBe(0);
		expect(k.prevented()).toBe(false);
	});
});
