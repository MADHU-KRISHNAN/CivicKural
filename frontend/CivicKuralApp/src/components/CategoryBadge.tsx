import React from 'react';
import { IssueCategory } from '../services/api';
import { useTranslation } from '../i18n';

interface CategoryBadgeProps {
  category: IssueCategory;
  showIcon?: boolean;
  size?: 'small' | 'medium' | 'large';
}

export const CategoryBadge: React.FC<CategoryBadgeProps> = ({
  category,
  showIcon = true,
  size = 'medium',
}) => {
  const { tCategory } = useTranslation();

  const getBadgeClass = (cat: IssueCategory) => {
    switch (cat) {
      case 'SANITATION_HYGIENE': return 'badge-success';
      case 'SERVICE_DELIVERY': return 'badge-info';
      case 'INFRASTRUCTURE_SAFETY': return 'badge-warning';
      case 'ADMINISTRATIVE': return 'badge-neutral';
      case 'CORRUPTION_ABUSE': return 'badge-danger';
      case 'POLICY_SYSTEMIC': return 'badge-ghost';
      default: return 'badge-neutral';
    }
  };

  const baseClass = `badge ${getBadgeClass(category)} ${size === 'large' ? 'badge-lg' : ''}`;

  return (
    <span className={baseClass}>
      {showIcon && <span>•</span>}
      <span>{tCategory(category)}</span>
    </span>
  );
};

export default CategoryBadge;
