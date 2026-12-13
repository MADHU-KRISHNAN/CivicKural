import React from 'react';
import { IssueStatus, PriorityLevel } from '../services/api';
import { useTranslation } from '../i18n';

interface StatusBadgeProps {
  status?: IssueStatus;
  priority?: PriorityLevel;
  type?: 'status' | 'priority';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  priority,
  type = 'status',
}) => {
  const { t, tPriority, tStatus } = useTranslation();

  if (type === 'priority' && priority) {
    const priorityConfig: Record<PriorityLevel, string> = {
      Low: 'badge-neutral',
      Medium: 'badge-info',
      High: 'badge-warning',
      Critical: 'badge-danger',
    };

    return (
      <span className={`badge ${priorityConfig[priority]}`}>
        {t('priorities.badgeLabel', { level: tPriority(priority) })}
      </span>
    );
  }

  if (status) {
    const statusConfig: Record<IssueStatus, string> = {
      Reported: 'badge-neutral',
      'In Progress': 'badge-warning',
      'Pending Verification': 'badge-info',
      Resolved: 'badge-success',
      Rejected: 'badge-danger',
    };

    return (
      <span className={`badge ${statusConfig[status]}`}>
        • {tStatus(status)}
      </span>
    );
  }

  return null;
};

export default StatusBadge;
