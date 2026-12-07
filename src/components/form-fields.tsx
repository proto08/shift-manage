import type { InputHTMLAttributes, ReactNode } from "react";
import { range } from "#/lib/domain";

type FieldApi = { state: { value: string }; handleChange: (v: string) => void };
/** Minimal structural type for the form object returned by useForm (string-valued fields). */
export type StringForm = { Field: React.ComponentType<any> };

type InputProps = Omit<
	InputHTMLAttributes<HTMLInputElement>,
	"name" | "value" | "onChange" | "form"
>;

/** <label>text<input/></label> bound to a TanStack Form field (string values, like DOM inputs). */
export function InputField({
	form,
	name,
	label,
	labelProps,
	...input
}: {
	form: StringForm;
	name: string;
	label: ReactNode;
	labelProps?: { id?: string; className?: string };
} & InputProps) {
	return (
		<form.Field name={name}>
			{(field: FieldApi) => (
				<label {...labelProps}>
					{label}
					<input
						{...input}
						name={name}
						value={field.state.value}
						onChange={(e) => field.handleChange(e.target.value)}
					/>
				</label>
			)}
		</form.Field>
	);
}

export function SelectField({
	form,
	name,
	label,
	id,
	children,
}: {
	form: StringForm;
	name: string;
	label: ReactNode;
	id?: string;
	children: ReactNode;
}) {
	return (
		<form.Field name={name}>
			{(field: FieldApi) => (
				<label>
					{label}
					<select
						id={id}
						name={name}
						value={field.state.value}
						onChange={(e) => field.handleChange(e.target.value)}
					>
						{children}
					</select>
				</label>
			)}
		</form.Field>
	);
}

export const dayOptions = [
	...range(28).map((n) => (
		<option key={n} value={String(n)}>
			{n}日
		</option>
	)),
	<option key="last" value="last">
		末日
	</option>,
];
