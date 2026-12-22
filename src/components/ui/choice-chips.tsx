import type { ComponentProps } from "react";

interface Props extends Omit<ComponentProps<"input">, "type" | "value"> {
  legend: string;
  options: ReadonlyArray<{ value: string; label: string }>;
}

/** Radio group styled as chips; works with React Hook Form's `register`. */
export function ChoiceChips({ legend, options, ...input }: Props) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-[13px] font-bold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-11 cursor-pointer items-center rounded-full border border-line bg-surface px-4 text-[13px] font-bold has-checked:border-primary has-checked:bg-primary-soft has-checked:text-primary-text has-focus-visible:outline-2 has-focus-visible:outline-primary"
          >
            <input type="radio" value={option.value} className="sr-only" {...input} />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
