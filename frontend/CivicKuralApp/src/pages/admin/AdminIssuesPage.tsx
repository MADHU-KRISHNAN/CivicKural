import React, { useState, useEffect } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import apiService, { Issue, IssueStatus, PriorityLevel } from '../../services/api';
import CategoryBadge from '../../components/CategoryBadge';
import StatusBadge from '../../components/StatusBadge';
import { useTranslation } from '../../i18n';

export const AdminIssuesPage: React.FC = () => {
  const { t, tCategory, tStatus, tPriority } = useTranslation();
  const [issues, setIssues] = useState<Issue[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedStatus, setSelectedStatus] = useState<string>('All');

  // Editing state for supervisory override modal
  const [editingIssue, setEditingIssue] = useState<Issue | null>(null);
  const [editStatus, setEditStatus] = useState<IssueStatus>('Reported');
  const [editPriority, setEditPriority] = useState<PriorityLevel>('Medium');
  const [editDepartment, setEditDepartment] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editProofPhoto, setEditProofPhoto] = useState<string | null>(null);
  const [saveLoading, setSaveLoading] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Export state
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportDateRange, setExportDateRange] = useState('All');
  const [exportDepartment, setExportDepartment] = useState('All');
  const [exportStatus, setExportStatus] = useState('All');

  // Custom Dropdown states
  const [isStatusDropdownOpen, setIsStatusDropdownOpen] = useState(false);

  useEffect(() => {
    loadIssues();
  }, []);

  const loadIssues = async () => {
    setLoading(true);
    const res = await apiService.getIssues();
    if (res.success && res.data) {
      // Sort automatically by priorityScore descending
      const sorted = [...res.data].sort((a, b) => {
        const scoreA = a.priorityScore || (a.priority === 'Critical' ? 85 : a.priority === 'High' ? 65 : 40);
        const scoreB = b.priorityScore || (b.priority === 'Critical' ? 85 : b.priority === 'High' ? 65 : 40);
        return scoreB - scoreA;
      });
      setIssues(sorted);
    }
    setLoading(false);
  };

  const openEditModal = (issue: Issue) => {
    setEditingIssue(issue);
    setEditStatus(issue.status);
    setEditPriority(issue.priority);
    setEditDepartment(issue.assignedDepartment || issue.tier2 || '');
    setEditNotes('');
    setEditProofPhoto(issue.resolutionProof?.photoUrl || issue.photoUrl || null);
    setValidationError(null);
  };

  const handleProofPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onloadend = () => {
        setEditProofPhoto(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveIssue = async () => {
    if (!editingIssue) return;
    setValidationError(null);

    // Mandate resolution proof details and photo before marking as Resolved
    if (editStatus === 'Resolved') {
      if (!editNotes.trim()) {
        setValidationError(t('adminIssues.errResolutionRequired'));
        return;
      }
    }

    setSaveLoading(true);

    const res = await apiService.updateIssueStatus(
      editingIssue.id,
      editStatus,
      editNotes,
      editDepartment,
      editPriority
    );

    if (res.success && res.data) {
      setIssues((prev) =>
        prev.map((i) => (i.id === editingIssue.id ? { ...res.data!, adminNotes: editNotes, assignedDepartment: editDepartment } : i))
      );
      setEditingIssue(null);
    } else {
      setValidationError(t('adminIssues.errUpdateFailed'));
    }
    setSaveLoading(false);
  };

  // Filtered Issues
  const filteredIssues = issues.filter((issue) => {
    const matchesSearch = (issue.title + ' ' + issue.description + ' ' + (issue.citizenName || '') + ' ' + (issue.tier2 || ''))
      .toLowerCase()
      .includes(searchTerm.toLowerCase());
    const matchesCat = selectedCategory === 'All' || issue.category === selectedCategory;
    const matchesStatus = selectedStatus === 'All' || issue.status === selectedStatus;
    return matchesSearch && matchesCat && matchesStatus;
  });

  const handleExportPDF = () => {
    const doc = new jsPDF();
    
    // Filter issues for export
    const now = new Date().getTime();
    const exportIssues = issues.filter(issue => {
      let matchesDate = true;
      if (exportDateRange === '7days') {
        matchesDate = (now - new Date(issue.createdAt).getTime()) <= 7 * 24 * 60 * 60 * 1000;
      } else if (exportDateRange === '30days') {
        matchesDate = (now - new Date(issue.createdAt).getTime()) <= 30 * 24 * 60 * 60 * 1000;
      }
      
      const dept = issue.assignedDepartment || issue.tier2 || 'Unassigned';
      const matchesDept = exportDepartment === 'All' || dept.includes(exportDepartment);
      const matchesStatus = exportStatus === 'All' || issue.status === exportStatus;
      
      return matchesDate && matchesDept && matchesStatus;
    });

    const total = exportIssues.length;
    const resolved = exportIssues.filter(i => i.status === 'Resolved').length;
    const pending = total - resolved;

    // Header
    doc.setFontSize(22);
    doc.setTextColor(2, 132, 199);
    doc.text('CivicKural Admin Transparency Report', 14, 22);
    
    doc.setFontSize(11);
    doc.setTextColor(100, 100, 100);
    doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, 30);
    
    // Summary Metrics
    doc.setFontSize(14);
    doc.setTextColor(40, 40, 40);
    doc.text('Summary Analytics', 14, 45);
    
    doc.setFontSize(12);
    doc.text(`Total Issues: ${total}`, 14, 53);
    doc.text(`Resolved: ${resolved}`, 60, 53);
    doc.text(`Pending: ${pending}`, 106, 53);

    // Table Data
    const tableColumn = ["ID", "Reported At", "Category", "Department", "Status", "Trust"];
    const tableRows = exportIssues.map(issue => [
      issue.reportId || issue.id.substring(0, 6),
      new Date(issue.createdAt).toLocaleDateString(),
      issue.category,
      issue.assignedDepartment || issue.tier2 || 'Unassigned',
      issue.status,
      `${((issue.trustScore || 0.95) * 100).toFixed(0)}%`
    ]);

    autoTable(doc, {
      startY: 65,
      head: [tableColumn],
      body: tableRows,
      theme: 'grid',
      headStyles: { fillColor: [2, 132, 199] }
    });

    doc.save(`civickural_report_${new Date().toISOString().split('T')[0]}.pdf`);
    setShowExportModal(false);
  };

  return (
    <div style={{ backgroundColor: 'var(--color-slate-50)', minHeight: '100vh', padding: '30px 24px', width: '100%', boxSizing: 'border-box', color: 'var(--color-slate-900)' }}>
      <div style={{ marginBottom: '25px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px', flexWrap: 'wrap' }}>
          <span style={{ backgroundColor: 'var(--color-primary)', color: '#ffffff', fontSize: '11px', fontWeight: '900', padding: '4px 10px', borderRadius: '12px', letterSpacing: '1px' }}>
            {t('adminIssues.badge')}
          </span>
          <span style={{ fontSize: '13px', color: 'var(--color-slate-600)' }}>{t('adminIssues.topSub')}</span>
        </div>
        <h1 style={{ fontSize: '30px', fontWeight: '900', color: 'var(--color-slate-900)' }}>
          {t('adminIssues.title')}
        </h1>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <p style={{ color: 'var(--color-slate-600)', fontSize: '15px', margin: 0 }}>
            {t('adminIssues.subtitle')}
          </p>
          <button 
            onClick={() => setShowExportModal(true)}
            className="btn-primary" 
            style={{ background: '#10b981', borderColor: '#10b981', display: 'flex', gap: '8px', alignItems: 'center' }}
          >
            <span>📄</span> {t('adminIssues.exportPdfBtn')}
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div style={{ backgroundColor: '#ffffff', borderRadius: '14px', border: '1px solid var(--color-slate-300)', padding: '18px', marginBottom: '25px' }}>
        <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ flex: '1 1 300px', display: 'flex', alignItems: 'center', backgroundColor: 'var(--color-slate-100)', border: '1px solid var(--color-slate-300)', borderRadius: '8px', padding: '0 14px' }}>
            <span style={{ marginRight: '10px', color: 'var(--color-slate-600)' }}>🔍</span>
            <input
              type="text"
              placeholder={t('adminIssues.searchPlaceholder')}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ border: 'none', background: 'transparent', outline: 'none', width: '100%', padding: '12px 0', fontSize: '14px', color: 'var(--color-slate-900)' }}
            />
          </div>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            style={{ padding: '12px 14px', borderRadius: '8px', border: '1px solid var(--color-slate-300)', backgroundColor: 'var(--color-slate-100)', color: 'var(--color-slate-900)', fontSize: '14px', outline: 'none', fontWeight: '600' }}
          >
            <option value="All">{t('adminIssues.allCategories')}</option>
            <option value="SANITATION_HYGIENE">{tCategory('SANITATION_HYGIENE')}</option>
            <option value="SERVICE_DELIVERY">{tCategory('SERVICE_DELIVERY')}</option>
            <option value="INFRASTRUCTURE_SAFETY">{tCategory('INFRASTRUCTURE_SAFETY')}</option>
            <option value="ADMINISTRATIVE">{tCategory('ADMINISTRATIVE')}</option>
            <option value="CORRUPTION_ABUSE">{tCategory('CORRUPTION_ABUSE')}</option>
            <option value="POLICY_SYSTEMIC">{tCategory('POLICY_SYSTEMIC')}</option>
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            style={{ padding: '12px 14px', borderRadius: '8px', border: '1px solid var(--color-slate-300)', backgroundColor: 'var(--color-slate-100)', color: 'var(--color-slate-900)', fontSize: '14px', outline: 'none', fontWeight: '600' }}
          >
            <option value="All">{t('adminIssues.allStatuses')}</option>
            <option value="Reported">{tStatus('Reported')}</option>
            <option value="In Progress">{tStatus('In Progress')}</option>
            <option value="Resolved">{tStatus('Resolved')}</option>
            <option value="Rejected">{tStatus('Rejected')}</option>
          </select>
        </div>
      </div>

      {/* Admin Table */}
      {loading ? (
        <div style={{ padding: '50px', textAlign: 'center' }}>
          <span className="spinner" style={{ borderColor: 'rgba(56, 189, 248, 0.2)', borderTopColor: 'var(--color-primary)' }} />
        </div>
      ) : (
        <div style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid var(--color-slate-300)', overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ backgroundColor: 'var(--color-slate-100)', borderBottom: '1px solid var(--color-slate-300)', color: 'var(--color-slate-600)', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                <th style={{ padding: '16px 20px' }}>{t('adminIssues.colPriorityScore')}</th>
                <th style={{ padding: '16px 20px' }}>{t('adminIssues.colGrievance')}</th>
                <th style={{ padding: '16px 20px' }}>{t('adminIssues.colCategory')}</th>
                <th style={{ padding: '16px 20px' }}>{t('adminIssues.colTrustScore')}</th>
                <th style={{ padding: '16px 20px' }}>{t('adminIssues.colStatus')}</th>
                <th style={{ padding: '16px 20px' }}>{t('adminIssues.colDepartment')}</th>
                <th style={{ padding: '16px 20px' }}>{t('adminIssues.colAction')}</th>
              </tr>
            </thead>
            <tbody>
              {filteredIssues.map((issue) => {
                const pScore = issue.priorityScore || (issue.priority === 'Critical' ? 85 : issue.priority === 'High' ? 65 : 40);
                const tScore = ((issue.trustScore || 0.95) * 100).toFixed(0);

                return (
                  <tr key={issue.id} style={{ borderBottom: '1px solid var(--color-slate-300)', transition: 'background-color 0.2s ease' }}>
                    <td style={{ padding: '16px 20px' }}>
                      <div
                        style={{
                          display: 'inline-block',
                          padding: '6px 12px',
                          borderRadius: '8px',
                          fontWeight: '900',
                          fontSize: '13px',
                          backgroundColor: pScore >= 70 ? '#450a0a' : pScore >= 40 ? '#451a03' : '#0c4a6e',
                          color: pScore >= 70 ? '#f87171' : pScore >= 40 ? '#fbbf24' : '#ffffff',
                          border: `1px solid ${pScore >= 70 ? '#991b1b' : pScore >= 40 ? '#78350f' : '#075985'}`,
                        }}
                      >
                        {t('adminIssues.scoreOutOf100', { score: pScore })}
                      </div>
                      {issue.isDuplicate && (
                        <span style={{ display: 'block', fontSize: '10px', color: '#f59e0b', fontWeight: '700', marginTop: '4px' }}>
                          {t('adminIssues.duplicateLinked')}
                        </span>
                      )}
                    </td>

                    <td style={{ padding: '16px 20px', maxWidth: '300px' }}>
                      <div style={{ fontWeight: '700', color: 'var(--color-slate-900)', marginBottom: '4px', lineHeight: '1.4' }}>{issue.title}</div>
                      <div style={{ fontSize: '12px', color: 'var(--color-slate-600)' }}>
                        {issue.tier1 ? `${issue.tier1} → ${issue.tier2}` : t('adminIssues.submittedBy', { name: issue.citizenName || t('common.citizen') })}
                      </div>
                    </td>

                    <td style={{ padding: '16px 20px' }}>
                      <CategoryBadge category={issue.category} size="small" />
                    </td>

                    <td style={{ padding: '16px 20px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'flex-start' }}>
                        <span style={{ padding: '3px 8px', borderRadius: '10px', fontSize: '11px', fontWeight: '700', backgroundColor: 'var(--color-slate-100)', color: 'var(--color-primary)', border: '1px solid var(--color-slate-300)' }}>
                          {t('adminIssues.trustPill', { score: tScore })}
                        </span>
                        {issue.imageAuthenticity && (
                          <span style={{ 
                            padding: '3px 8px', 
                            borderRadius: '10px', 
                            fontSize: '10px', 
                            fontWeight: '700', 
                            backgroundColor: issue.imageAuthenticity.isAiGenerated || issue.imageAuthenticity.isWebDuplicate ? '#450a0a' : issue.imageAuthenticity.hasExifData ? '#064e3b' : '#422006', 
                            color: issue.imageAuthenticity.isAiGenerated || issue.imageAuthenticity.isWebDuplicate ? '#fca5a5' : issue.imageAuthenticity.hasExifData ? '#6ee7b7' : '#fcd34d', 
                            border: '1px solid',
                            borderColor: issue.imageAuthenticity.isAiGenerated || issue.imageAuthenticity.isWebDuplicate ? '#991b1b' : issue.imageAuthenticity.hasExifData ? '#059669' : '#b45309'
                          }}>
                            {issue.imageAuthenticity.isAiGenerated || issue.imageAuthenticity.isWebDuplicate ? t('adminIssues.suspectedFake') : issue.imageAuthenticity.hasExifData ? t('adminIssues.cameraVerified') : t('adminIssues.metadataMissing')}
                          </span>
                        )}
                      </div>
                    </td>

                    <td style={{ padding: '16px 20px' }}>
                      <StatusBadge status={issue.status} />
                    </td>

                    <td style={{ padding: '16px 20px', fontSize: '13px', fontWeight: '600', color: 'var(--color-primary)' }}>
                      {issue.assignedDepartment || issue.tier2 || t('common.unassigned')}
                    </td>

                    <td style={{ padding: '16px 20px' }}>
                      <button
                        onClick={() => openEditModal(issue)}
                        style={{
                          backgroundColor: 'var(--color-primary)', color: '#ffffff',
                          border: 'none',
                          borderRadius: '8px',
                          padding: '8px 16px',
                          fontSize: '12px',
                          fontWeight: '700',
                          cursor: 'pointer',
                        }}
                      >
                        {t('adminIssues.triageOverrideBtn')}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Inline Supervisory Override & Proof Modal */}
      {editingIssue && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(255, 255, 255, 0.8)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: '20px', overflowY: 'auto' }}>
          <div style={{ background: '#ffffff', border: '1px solid var(--color-slate-300)', borderRadius: '16px', maxWidth: '580px', width: '100%', padding: '30px', boxShadow: '0 20px 40px rgba(0,0,0,0.5)', color: 'var(--color-slate-900)', maxHeight: '90vh', overflowY: 'auto' }}>
            <h2 style={{ fontSize: '22px', fontWeight: '800', color: 'var(--color-slate-900)', marginBottom: '6px' }}>
              {t('adminIssues.modalTitle', { id: editingIssue.id })}
            </h2>
            <p style={{ fontSize: '13px', color: 'var(--color-slate-600)', marginBottom: '20px' }}>
              {t('adminIssues.modalSubtitle')}
            </p>

            {validationError && (
              <div style={{ backgroundColor: '#450a0a', border: '1px solid #991b1b', color: '#fca5a5', padding: '12px', borderRadius: '8px', fontSize: '13px', marginBottom: '16px' }}>
                ⚠️ {validationError}
              </div>
            )}

            {/* Visual Verification Audit Box */}
            {editingIssue && editingIssue.imageAuthenticity && (
              <div style={{ backgroundColor: 'var(--color-slate-100)', border: '1px solid var(--color-slate-300)', borderRadius: '8px', padding: '14px', marginBottom: '16px' }}>
                <h3 style={{ fontSize: '14px', fontWeight: '700', color: 'var(--color-slate-800)', margin: '0 0 10px 0' }}>{t('adminIssues.visualAuditTitle')}</h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', fontSize: '13px' }}>
                  <div style={{ color: 'var(--color-slate-600)' }}>{t('adminIssues.authenticityScore')}</div>
                  <div style={{ fontWeight: '700', color: editingIssue.imageAuthenticity.authenticityScore >= 80 ? '#059669' : '#dc2626' }}>
                    {editingIssue.imageAuthenticity.authenticityScore}%
                  </div>
                  <div style={{ color: 'var(--color-slate-600)' }}>{t('adminIssues.aiGenerated')}</div>
                  <div style={{ fontWeight: '700', color: editingIssue.imageAuthenticity.isAiGenerated ? '#dc2626' : 'var(--color-slate-800)' }}>
                    {editingIssue.imageAuthenticity.isAiGenerated ? t('adminIssues.yesSuspected') : t('common.no')}
                  </div>
                  <div style={{ color: 'var(--color-slate-600)' }}>{t('adminIssues.webDuplicate')}</div>
                  <div style={{ fontWeight: '700', color: editingIssue.imageAuthenticity.isWebDuplicate ? '#dc2626' : 'var(--color-slate-800)' }}>
                    {editingIssue.imageAuthenticity.isWebDuplicate ? t('adminIssues.yesSuspected') : t('common.no')}
                  </div>
                  <div style={{ color: 'var(--color-slate-600)' }}>{t('adminIssues.metadataStatus')}</div>
                  <div style={{ fontWeight: '700', color: editingIssue.imageAuthenticity.hasExifData ? '#059669' : '#d97706' }}>
                    {editingIssue.imageAuthenticity.hasExifData ? t('adminIssues.verifiedExif') : t('adminIssues.missing')}
                  </div>
                </div>
                {editingIssue.imageAuthenticity.flags && editingIssue.imageAuthenticity.flags.length > 0 && (
                  <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--color-slate-300)' }}>
                    <div style={{ fontSize: '12px', color: 'var(--color-slate-600)', marginBottom: '4px' }}>{t('adminIssues.activeFlags')}</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {editingIssue.imageAuthenticity.flags.map(flag => (
                        <span key={flag} style={{ padding: '2px 6px', background: '#334155', borderRadius: '4px', fontSize: '11px', color: '#ffffff', fontWeight: '600' }}>
                          {flag}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '24px' }}>
              <div style={{ position: 'relative' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--color-slate-700)', marginBottom: '6px' }}>{t('adminIssues.statusTransition')}</label>
                <div 
                  onClick={() => setIsStatusDropdownOpen(!isStatusDropdownOpen)}
                  style={{ width: '100%', padding: '12px 14px', borderRadius: '8px', border: '1px solid var(--color-slate-300)', backgroundColor: 'var(--color-slate-100)', color: 'var(--color-slate-900)', fontSize: '14px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', transition: 'all 0.2s', outline: isStatusDropdownOpen ? '2px solid var(--color-primary)' : 'none' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontWeight: '600' }}>
                      {editStatus === 'In Progress' && editingIssue?.status === 'Pending Verification' ? t('adminIssues.needsRework') : tStatus(editStatus)}
                    </span>
                  </div>
                  <span style={{ fontSize: '12px', color: 'var(--color-slate-600)', transform: isStatusDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}>▼</span>
                </div>
                
                {isStatusDropdownOpen && (
                  <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: '8px', backgroundColor: '#ffffff', border: '1px solid var(--color-slate-300)', borderRadius: '8px', zIndex: 10, overflow: 'hidden', boxShadow: '0 10px 25px rgba(0,0,0,0.5)' }}>
                    {[
                      { value: 'Reported', label: tStatus('Reported'), desc: t('adminIssues.optReportedDesc') },
                      { value: 'In Progress', label: editingIssue?.status === 'Pending Verification' ? t('adminIssues.needsRework') : tStatus('In Progress'), desc: editingIssue?.status === 'Pending Verification' ? t('adminIssues.optReworkDesc') : t('adminIssues.optInProgressDesc') },
                      { value: 'Resolved', label: tStatus('Resolved'), desc: t('adminIssues.optResolvedDesc') },
                      { value: 'Rejected', label: tStatus('Rejected'), desc: t('adminIssues.optRejectedDesc') }
                    ].map(option => (
                      <div 
                        key={option.value}
                        onClick={() => { setEditStatus(option.value as IssueStatus); setIsStatusDropdownOpen(false); }}
                        style={{ padding: '12px 14px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '12px', borderBottom: '1px solid var(--color-slate-300)', backgroundColor: editStatus === option.value ? '#0f172a' : 'transparent', transition: 'background-color 0.2s' }}
                        onMouseOver={(e) => e.currentTarget.style.backgroundColor = '#0f172a'}
                        onMouseOut={(e) => e.currentTarget.style.backgroundColor = editStatus === option.value ? '#0f172a' : 'transparent'}
                      >
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ color: editStatus === option.value ? '#f8fafc' : 'var(--color-slate-900)', fontWeight: '600', fontSize: '14px' }}>{option.label}</span>
                          <span style={{ color: 'var(--color-slate-500)', fontSize: '11px', marginTop: '2px' }}>{option.desc}</span>
                        </div>
                        {editStatus === option.value && <span style={{ marginLeft: 'auto', color: 'var(--color-primary)', fontSize: '16px', fontWeight: 'bold' }}>✓</span>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--color-slate-700)', marginBottom: '6px' }}>{t('adminIssues.priorityOverride')}</label>
                <select
                  value={editPriority}
                  onChange={(e) => setEditPriority(e.target.value as PriorityLevel)}
                  style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--color-slate-300)', backgroundColor: 'var(--color-slate-100)', color: 'var(--color-slate-900)', fontSize: '14px', outline: 'none' }}
                >
                  <option value="Low">{tPriority('Low')}</option>
                  <option value="Medium">{tPriority('Medium')}</option>
                  <option value="High">{tPriority('High')}</option>
                  <option value="Critical">{tPriority('Critical')}</option>
                </select>
              </div>

              {editingIssue?.resolutionProof?.notes && (
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--color-slate-700)', marginBottom: '6px' }}>
                    {t('adminIssues.staffProofMessage')}
                  </label>
                  <div style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--color-slate-300)', backgroundColor: '#ffffff', color: 'var(--color-slate-600)', fontSize: '14px', boxSizing: 'border-box', fontStyle: 'italic' }}>
                    {editingIssue.resolutionProof.notes}
                  </div>
                </div>
              )}

              {editProofPhoto && (
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--color-slate-700)', marginBottom: '6px' }}>
                    {t('adminIssues.uploadedProofPhoto')}
                  </label>
                  <div style={{ padding: '12px', borderRadius: '8px', border: '1px solid var(--color-slate-300)', backgroundColor: 'var(--color-slate-100)', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <span style={{ fontSize: '24px' }}>🖼️</span>
                    <div style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '13px', color: 'var(--color-slate-800)', fontWeight: '600' }}>
                      {editProofPhoto.split('/').pop() || t('adminIssues.proofDocument')}
                    </div>
                    <a 
                      href={editProofPhoto.startsWith('http') || editProofPhoto.startsWith('data:') ? editProofPhoto : `http://localhost:5000${editProofPhoto}`}
                      target="_blank" 
                      rel="noopener noreferrer"
                      style={{ padding: '6px 12px', backgroundColor: 'var(--color-primary)', color: '#ffffff', textDecoration: 'none', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', transition: 'background-color 0.2s' }}
                    >
                      {t('adminIssues.openImage')}
                    </a>
                  </div>
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--color-slate-700)', marginBottom: '6px' }}>
                  {editStatus === 'In Progress' && editingIssue?.status === 'Pending Verification' 
                    ? t('adminIssues.reworkMessageLabel') 
                    : `${t('adminIssues.officialResolutionLabel')} ${editStatus === 'Resolved' ? '*' : ''}`}
                </label>
                <textarea
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder={editStatus === 'In Progress' && editingIssue?.status === 'Pending Verification' ? t('adminIssues.reworkPlaceholder') : t('adminIssues.resolutionPlaceholder')}
                  rows={3}
                  style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--color-slate-300)', backgroundColor: 'var(--color-slate-100)', color: 'var(--color-slate-900)', fontSize: '14px', boxSizing: 'border-box', fontFamily: 'inherit', outline: 'none' }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button
                type="button"
                onClick={() => setEditingIssue(null)}
                style={{ padding: '12px 20px', borderRadius: '8px', border: '1px solid var(--color-slate-300)', background: 'var(--color-slate-100)', color: 'var(--color-slate-600)', cursor: 'pointer', fontWeight: '600' }}
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={handleSaveIssue}
                disabled={saveLoading}
                className="btn-primary"
                style={{ padding: '12px 24px', fontSize: '14px' }}
              >
                {saveLoading ? <span className="spinner" /> : (editStatus === 'In Progress' && editingIssue?.status === 'Pending Verification' ? t('adminIssues.submitRework') : t('adminIssues.saveTriageDispatch'))}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Export Report Modal */}
      {showExportModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(255, 255, 255, 0.8)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: '20px' }}>
          <div style={{ background: '#ffffff', border: '1px solid var(--color-slate-300)', borderRadius: '16px', maxWidth: '480px', width: '100%', padding: '30px', boxShadow: '0 20px 40px rgba(0,0,0,0.5)', color: 'var(--color-slate-900)' }}>
            <h2 style={{ fontSize: '22px', fontWeight: '800', color: 'var(--color-slate-900)', marginBottom: '6px' }}>
              {t('adminIssues.exportModalTitle')}
            </h2>
            <p style={{ fontSize: '13px', color: 'var(--color-slate-600)', marginBottom: '20px' }}>
              {t('adminIssues.exportModalSubtitle')}
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '24px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--color-slate-700)', marginBottom: '6px' }}>{t('adminIssues.timeRange')}</label>
                <select
                  value={exportDateRange}
                  onChange={(e) => setExportDateRange(e.target.value)}
                  style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--color-slate-300)', backgroundColor: 'var(--color-slate-100)', color: 'var(--color-slate-900)', fontSize: '14px', outline: 'none' }}
                >
                  <option value="All">{t('adminIssues.allTime')}</option>
                  <option value="7days">{t('adminIssues.last7Days')}</option>
                  <option value="30days">{t('adminIssues.last30Days')}</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--color-slate-700)', marginBottom: '6px' }}>{t('adminIssues.departmentFilter')}</label>
                <select
                  value={exportDepartment}
                  onChange={(e) => setExportDepartment(e.target.value)}
                  style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--color-slate-300)', backgroundColor: 'var(--color-slate-100)', color: 'var(--color-slate-900)', fontSize: '14px', outline: 'none' }}
                >
                  <option value="All">{t('adminIssues.allDepartments')}</option>
                  <option value="Sanitation Board">{t('adminIssues.deptSanitation')}</option>
                  <option value="Public Works Dept">{t('adminIssues.deptPwd')}</option>
                  <option value="Traffic Control">{t('adminIssues.deptTraffic')}</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--color-slate-700)', marginBottom: '6px' }}>{t('adminIssues.statusFilter')}</label>
                <select
                  value={exportStatus}
                  onChange={(e) => setExportStatus(e.target.value)}
                  style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--color-slate-300)', backgroundColor: 'var(--color-slate-100)', color: 'var(--color-slate-900)', fontSize: '14px', outline: 'none' }}
                >
                  <option value="All">{t('adminIssues.allStatuses')}</option>
                  <option value="Resolved">{t('adminIssues.resolvedOnly')}</option>
                  <option value="Pending Verification">{tStatus('Pending Verification')}</option>
                  <option value="In Progress">{t('adminIssues.unsolvedOnly')}</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                style={{ padding: '12px 20px', borderRadius: '8px', border: '1px solid var(--color-slate-300)', background: 'var(--color-slate-100)', color: 'var(--color-slate-600)', cursor: 'pointer', fontWeight: '600' }}
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={handleExportPDF}
                className="btn-primary"
                style={{ padding: '12px 24px', fontSize: '14px', background: '#10b981', borderColor: '#10b981' }}
              >
                {t('adminIssues.downloadPdf')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminIssuesPage;
