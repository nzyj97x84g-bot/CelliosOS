/**
 * Purpose:
 *   Starter reusable component template.
 *
 * Architecture:
 *   Shared/design-system compatible component layer.
 *
 * Notes:
 *   Keep components small, typed and presentational where possible.
 */
type ExampleComponentProps = {
  title: string;
};

export function ExampleComponent({ title }: ExampleComponentProps) {
  return <div>{title}</div>;
}
