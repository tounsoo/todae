/// <reference lib="esnext.temporal" preserve="true" />
import { Affix, Group, Icon, Root, Row } from './Field.Root.js';
import { TextInput } from './Field.TextInput.js';
import { NumberInput } from './Field.NumberInput.js';
import { OneTimeCode } from './Field.OneTimeCode.js';
import { Decrement, Increment } from './Field.StepButton.js';
import { Textarea } from './Field.Textarea.js';
import { ChipInput } from './Field.ChipInput.js';
import { Select } from './Field.Select.js';
import { DateInput } from './Field.DateInput.js';
import { TimeInput } from './Field.TimeInput.js';
import { DateTimeInput } from './Field.DateTimeInput.js';
import { DateRangeInput } from './Field.DateRangeInput.js';
import { Picker } from './Field.Picker.js';
import { Counter } from './Field.Counter.js';

export type {
  FieldAffixProps,
  FieldGroupProps,
  FieldIconProps,
  FieldRootProps,
  FieldRowProps,
} from './Field.Root.js';
export type { FieldTextInputType, FieldTextInputProps } from './Field.TextInput.js';
export type { FieldNumberInputProps } from './Field.NumberInput.js';
export type { FieldOneTimeCodeCharacters, FieldOneTimeCodeProps } from './Field.OneTimeCode.js';
export type { FieldDecrementProps, FieldIncrementProps } from './Field.StepButton.js';
export type { FieldTextareaHighlight } from './TextareaHighlights.js';
export type { FieldTextareaProps } from './Field.Textarea.js';
export type { FieldChipInputProps } from './Field.ChipInput.js';
export type { FieldSelectProps } from './Field.Select.js';
export type { FieldDateInputProps } from './Field.DateInput.js';
export type { FieldTimeInputProps } from './Field.TimeInput.js';
export type { FieldDateTimeInputProps } from './Field.DateTimeInput.js';
export type { FieldDateRangeInputProps } from './Field.DateRangeInput.js';
export type { FieldPickerCloseReason, FieldPickerControls, FieldPickerProps } from './Field.Picker.js';
export type { FieldCounterProps } from './Field.Counter.js';

export const Field = {
  Root,
  TextInput,
  NumberInput,
  OneTimeCode,
  Textarea,
  ChipInput,
  Select,
  DateInput,
  TimeInput,
  DateTimeInput,
  DateRangeInput,
  Picker,
  Icon,
  Affix,
  Increment,
  Decrement,
  Counter,
  Row,
  Group,
} as const;
