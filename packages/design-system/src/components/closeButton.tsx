import { useGlyphs } from '../providers/GlyphsProvider.js';
import { Button, type ButtonActionProps } from './Button.js';
import { useButtonName } from './buttonName.js';
import { CrossGlyph, glyphOr } from './glyphs.js';

export type CloseButtonProps = ButtonActionProps & {
  fallbackName: string;
};

export function CloseButton({ fallbackName, 'aria-label': ariaLabel, children, ref, ...props }: CloseButtonProps) {
  const [label, refs] = useButtonName(children, ariaLabel, ref, fallbackName);
  const { close } = useGlyphs();
  return (
    <Button.Root
      variant="ghost"
      // Todae's own close shows no tip, as a text × never did: a dialog's first
      // focus often lands on it.
      tooltip={children == null ? false : undefined}
      aria-label={label}
      {...props}
      ref={refs}
    >
      {children ?? <Button.Icon>{glyphOr(close, <CrossGlyph />)}</Button.Icon>}
    </Button.Root>
  );
}
