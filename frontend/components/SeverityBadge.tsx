import clsx from 'clsx';

interface SeverityBadgeProps {
  severity: string;
  confidence?: number;
  size?: 'sm' | 'md' | 'lg';
}

const severityConfig = {
  P0: {
    label: 'P0 - Critical',
    color: 'bg-red-500',
    textColor: 'text-red-500',
    bgLight: 'bg-red-50',
    border: 'border-red-200',
  },
  P1: {
    label: 'P1 - High',
    color: 'bg-orange-500',
    textColor: 'text-orange-500',
    bgLight: 'bg-orange-50',
    border: 'border-orange-200',
  },
  P2: {
    label: 'P2 - Medium',
    color: 'bg-yellow-500',
    textColor: 'text-yellow-600',
    bgLight: 'bg-yellow-50',
    border: 'border-yellow-200',
  },
  P3: {
    label: 'P3 - Low',
    color: 'bg-green-500',
    textColor: 'text-green-600',
    bgLight: 'bg-green-50',
    border: 'border-green-200',
  },
};

export default function SeverityBadge({ severity, confidence, size = 'md' }: SeverityBadgeProps) {
  const config = severityConfig[severity as keyof typeof severityConfig] || severityConfig.P3;

  const sizeClasses = {
    sm: 'px-2 py-0.5 text-xs',
    md: 'px-3 py-1 text-sm',
    lg: 'px-4 py-2 text-base',
  };

  return (
    <div className="inline-flex items-center gap-2">
      <span
        className={clsx(
          'inline-flex items-center rounded-full font-medium border',
          config.bgLight,
          config.textColor,
          config.border,
          sizeClasses[size]
        )}
      >
        <span className={clsx('w-2 h-2 rounded-full mr-1.5', config.color)} />
        {config.label}
      </span>
      {confidence !== undefined && (
        <span className="text-xs text-gray-500">
          {(confidence * 100).toFixed(0)}% confidence
        </span>
      )}
    </div>
  );
}
