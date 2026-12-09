import './payday-logo.css';

type LogoVariant = 'symbol' | 'horizontal' | 'stacked';

type Props = {
  variant?: LogoVariant;
  /** Set when a visible service name already describes the image. */
  decorative?: boolean;
  className?: string;
};

export function PaydayLogo({ variant = 'horizontal', decorative = false, className }: Props) {
  const classes = ['payday-brand-logo', 'payday-brand-logo--' + variant, className].filter(Boolean).join(' ');
  if (variant === 'symbol') {
    return <img className={classes} src="/brand/symbol.png" width={150} height={104}
      alt={decorative ? '' : '우리WON 페이데이'} aria-hidden={decorative || undefined} />;
  }
  const stacked = variant === 'stacked';
  return (
    <span className={classes} role={decorative ? undefined : 'img'} aria-label={decorative ? undefined : '우리WON 페이데이'} aria-hidden={decorative || undefined}>
      <img className="payday-brand-part-symbol" src="/brand/symbol.png" width={150} height={104} alt="" />
      <img className="payday-brand-part-wordmark" src={stacked ? '/brand/wordmark-stacked.svg' : '/brand/wordmark-horizontal.svg'} width={stacked ? 416 : 717} height={stacked ? 176 : 83} alt="" />
    </span>
  );
}
