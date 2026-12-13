import { Colors } from '@/constants/theme';
import { useTheme } from '@/context/ThemeContext';
import { useColorScheme } from '@/hooks/use-color-scheme';

export function useThemeColor(
  props: { light?: string; dark?: string },
  colorName: keyof typeof Colors.light & keyof typeof Colors.dark
) {
  const scheme = useColorScheme() ?? 'light';
  const { tokens } = useTheme();
  const colorFromProps = props[scheme];

  if (colorFromProps) {
    return colorFromProps;
  }

  // App is light-only; read active theme tokens for light surface/text roles
  switch (colorName) {
    case 'text':
      return tokens.text.primary;
    case 'background':
      return tokens.bg;
    case 'tint':
      return tokens.cta.primary;
    case 'icon':
      return tokens.text.muted;
    case 'tabIconDefault':
      return tokens.nav.off;
    case 'tabIconSelected':
      return tokens.nav.on;
    default:
      return Colors[scheme][colorName];
  }
}
