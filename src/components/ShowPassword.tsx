/**
 * "Show password": lets the person check what they typed. It only changes how the field is drawn;
 * the value goes nowhere new. Fields that use it also switch spell checking off, so a browser
 * never sends a visible password to a spelling service.
 */
export function ShowPassword({
  checked,
  onChange,
  label = 'Show password',
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** "Show passwords" when it covers more than one field. */
  label?: string;
}) {
  return (
    <label className="flex w-fit cursor-pointer items-center gap-2 text-sm text-fg-secondary">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4 accent-brand-600"
      />
      {label}
    </label>
  );
}

/** What a password input needs so that it can be shown safely. */
export const passwordInputProps = (visible: boolean) =>
  ({
    type: visible ? 'text' : 'password',
    spellCheck: false,
    autoCapitalize: 'off',
    autoCorrect: 'off',
  }) as const;
