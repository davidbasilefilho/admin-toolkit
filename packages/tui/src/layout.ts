/** Larguras que preservam leitura e impedem sobreposição do formulário. */
export const layoutBreakpoints = {
  medium: 72,
  wide: 108,
} as const;

export type LayoutMode = "medium" | "narrow" | "wide";

/** Determina a composição reativa da tela a partir das colunas disponíveis. */
export function getLayoutMode(width: number): LayoutMode {
  if (width >= layoutBreakpoints.wide) {
    return "wide";
  }
  if (width >= layoutBreakpoints.medium) {
    return "medium";
  }
  return "narrow";
}
