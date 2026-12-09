import { forwardRef, useState, type ComponentRef } from "react";
import { Text, TextInput, View, type TextInputProps } from "react-native";
import { colors } from "@/lib/theme";

interface Props extends TextInputProps {
  label?: string;
  hint?: string;
  error?: string;
  valid?: boolean;
  left?: React.ReactNode;
  right?: React.ReactNode;
  inputClassName?: string;
}

export const Input = forwardRef<ComponentRef<typeof TextInput>, Props>(function Input({ label, hint, error, valid, left, right, inputClassName = "", ...rest }, ref) {
  const [focus, setFocus] = useState(false);
  const border = error ? "border-bad" : valid ? "border-ok" : focus ? "border-brand" : "border-line dark:border-night-line";
  return (
    <View>
      {label ? <Text className="mb-1.5 font-sansSemi text-[13px] text-ink2 dark:text-night-text2">{label}</Text> : null}
      <View className={`min-h-[52px] flex-row items-center rounded-xl border bg-white px-3.5 dark:bg-night-card ${border}`}>
        {left}
        <TextInput
          ref={ref}
          placeholderTextColor={colors.ink2}
          onFocus={(e) => { setFocus(true); rest.onFocus?.(e); }}
          onBlur={(e) => { setFocus(false); rest.onBlur?.(e); }}
          className={`h-[52px] flex-1 font-sans text-[16px] text-ink dark:text-night-text ${inputClassName}`}
          {...rest}
        />
        {right}
      </View>
      {error || hint ? <Text className={`mt-1.5 text-[12px] ${error ? "font-sansSemi text-badInk" : "font-sans text-ink2 dark:text-night-text2"}`}>{error || hint}</Text> : null}
    </View>
  );
});
