# components/

Shared UI used by more than one screen. Anything used by exactly one screen belongs beside that screen or
inline in it.

## Conventions

- `PascalCase.tsx`, one component per file.
- **NativeWind (Tailwind) classes** for styling — `global.css` and `tailwind.config.js` define the tokens.
  Avoid inline `StyleSheet` objects in new components unless there is a measured reason.
- `expo-image` for images (it caches); `@shopify/flash-list` for long lists.
- Fonts: Manrope, Playfair Display, Work Sans, loaded in `app/_layout.tsx`.

## Gotchas

- **Target 360px width.** Most layout defects in this app only appear on a small screen.
- **A component that displays money takes a preformatted string or an integer-rupee number** — it does not
  compute. Formatting is `en-IN` with `₹`.
- `react-native-reanimated` 4 with `react-native-worklets`: animated styles must follow the current API, not
  the Reanimated 2 patterns most online examples show.
- The React Compiler is enabled, so manual `useMemo`/`useCallback` is usually unnecessary. Do not add it
  reflexively.
