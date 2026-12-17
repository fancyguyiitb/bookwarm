const VARIANTS = {
  primary: 'bg-cobalt text-white hover:bg-cobalt-deep',
  danger: 'bg-danger text-white hover:brightness-90',
  quiet: 'text-cobalt hover:bg-cobalt/10',
};

export default function Button({ variant = 'primary', className = '', ...props }) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}
