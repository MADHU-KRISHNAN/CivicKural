import React from 'react';
import { Issue } from '../services/api';
import CategoryBadge from './CategoryBadge';
import StatusBadge from './StatusBadge';

interface IssueCardProps {
  issue: Issue;
}

const IssueCard: React.FC<IssueCardProps> = ({ issue }) => {
  return (
    <div className="glass-card d-flex flex-col h-full" style={{ padding: '24px', backgroundColor: '#ffffff', borderRadius: '16px' }}>
      <div className="d-flex justify-between align-center mb-4 gap-2">
        <CategoryBadge category={issue.category} size="small" />
        <StatusBadge status={issue.status} />
      </div>

      <h3 className="issue-card-title" style={{ fontSize: '18px', fontWeight: 800, color: 'var(--color-slate-900)', marginBottom: '8px', lineHeight: 1.3 }}>
        {issue.title}
      </h3>

      <p className="issue-card-desc" style={{ fontSize: '14px', color: 'var(--color-slate-600)', marginBottom: '16px', lineHeight: 1.5, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
        {issue.description}
      </p>

      {issue.location && issue.location.address && (
        <p className="issue-card-meta" style={{ fontSize: '13px', color: 'var(--color-slate-500)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginBottom: '16px' }}>
          📍 {issue.location.address}
        </p>
      )}

      <div className="issue-card-footer" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: '16px', borderTop: '1px solid var(--color-slate-100)' }}>
        <StatusBadge priority={issue.priority} type="priority" />
        {issue.upvotes !== undefined && (
          <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--color-slate-500)', backgroundColor: 'var(--color-slate-50)', padding: '4px 10px', borderRadius: '12px' }}>
            👍 {issue.upvotes}
          </span>
        )}
      </div>
    </div>
  );
};

export default IssueCard;
