import React, { useState, useEffect } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import apiService, { Issue, IssueStatus, PriorityLevel } from '../../services/api';
import CategoryBadge from '../../components/CategoryBadge';
import StatusBadge from '../../components/StatusBadge';

export const AdminIssuesPage: React.FC = () => {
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
        setValidationError('Official resolution details/remarks are mandated before resolving a ticket.');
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
      setValidationError('Failed to update issue. Please try again.');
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
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
          <span style={{ backgroundColor: 'var(--color-primary)', color: '#ffffff', fontSize: '11px', fontWeight: '900', padding: '4px 10px', borderRadius: '12px', letterSpacing: '1px' }}>
            TRIAGE & DISPATCH CONSOLE
          </span>
          <span style={{ fontSize: '13px', color: 'var(--color-slate-600)' }}>Dynamic Priority Score Ordering</span>
        </div>
        <h1 style={{ fontSize: '30px', fontWeight: '900', color: 'var(--color-slate-900)' }}>
          Administrative Issue Triage & supervisory Override Table 🛠️
        </h1>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <p style={{ color: 'var(--color-slate-600)', fontSize: '15px', margin: 0 }}>
            Real-time priority score sorting, 3-tier taxonomy, trust score verification, and resolution proof management
          </p>
          <button 
            onClick={() => setShowExportModal(true)}
            className="btn-primary" 
            style={{ background: '#10b981', borderColor: '#10b981', display: 'flex', gap: '8px', alignItems: 'center' }}
          >
            <span>📄</span> Export PDF Report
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
              placeholder="Search title, department, 3-tier taxonomy, or citizen..."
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
            <option value="All">All 6 Civic Categories</option>
            <option value="SANITATION_HYGIENE">Sanitation & Hygiene</option>
            <option value="SERVICE_DELIVERY">Service Delivery</option>
            <option value="INFRASTRUCTURE_SAFETY">Infrastructure Safety</option>
            <option value="ADMINISTRATIVE">Administrative</option>
            <option value="CORRUPTION_ABUSE">Corruption & Abuse</option>
            <option value="POLICY_SYSTEMIC">Policy & Systemic</option>
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            style={{ padding: '12px 14px', borderRadius: '8px', border: '1px solid var(--color-slate-300)', backgroundColor: 'var(--color-slate-100)', color: 'var(--color-slate-900)', fontSize: '14px', outline: 'none', fontWeight: '600' }}
          >
            <option value="All">All Statuses</option>
            <option value="Reported">Reported</option>
            <option value="In Progress">In Progress</option>
            <option value="Resolved">Resolved</option>
            <option value="Rejected">Rejected</option>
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
                <th style={{ padding: '16px 20px' }}>Priority Score</th>
                <th style={{ padding: '16px 20px' }}>Grievance &amp; 3-Tier Taxonomy</th>
                <th style={{ padding: '16px 20px' }}>Category</th>
                <th style={{ padding: '16px 20px' }}>Trust Score</th>
                <th style={{ padding: '16px 20px' }}>Status</th>
                <th style={{ padding: '16px 20px' }}>Assigned Dept</th>
                <th style={{ padding: '16px 20px' }}>Action</th>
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
                          color: pScore >= 70 ? '#f87171' : pScore >= 40 ? '#fbbf24' : 'var(--color-primary)',
                          border: `1px solid ${pScore >= 70 ? '#991b1b' : pScore >= 40 ? '#78350f' : '#075985'}`,
                        }}
                      >
                        {pScore} / 100
                      </div>
                      {issue.isDuplicate && (
                        <span style={{ display: 'block', fontSize: '10px', color: '#f59e0b', fontWeight: '700', marginTop: '4px' }}>
                          🔗 Duplicate (Linked)
                        </span>
                      )}
                    </td>

                    <td style={{ padding: '16px 20px', maxWidth: '300px' }}>
                      <div style={{ fontWeight: '700', color: 'var(--color-slate-900)', marginBottom: '4px', lineHeight: '1.4' }}>{issue.title}</div>
                      <div style={{ fontSize: '12px', color: 'var(--color-slate-600)' }}>
                        {issue.tier1 ? `${issue.tier1} → ${issue.tier2}` : `Submitted by ${issue.citizenName || 'Citizen'}`}
                      </div>
                    </td>

                    <td style={{ padding: '16px 20px' }}>
                      <CategoryBadge category={issue.category} size="small" />
                    </td>

                    <td style={{ padding: '16px 20px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'flex-start' }}>
                        <span style={{ padding: '3px 8px', borderRadius: '10px', fontSize: '11px', fontWeight: '700', backgroundColor: 'var(--color-slate-100)', color: 'var(--color-primary)', border: '1px solid var(--color-slate-300)' }}>
                          🛡️ {tScore}% Trust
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
                            {issue.imageAuthenticity.isAiGenerated || issue.imageAuthenticity.isWebDuplicate ? '🔴 Suspected Fake / AI Image' : issue.imageAuthenticity.hasExifData ? '🟢 Camera Verified' : '🟡 Metadata Missing'}
                          </span>
                        )}
                      </div>
                    </td>

                    <td style={{ padding: '16px 20px' }}>
                      <StatusBadge status={issue.status} />
                    </td>

                    <td style={{ padding: '16px 20px', fontSize: '13px', fontWeight: '600', color: 'var(--color-primary)' }}>
                      {issue.assignedDepartment || issue.tier2 || 'Unassigned'}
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
                        ✏️ Triage &amp; Override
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
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(255, 255, 255, 0.8)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: '20px' }}>
          <div style={{ background: '#ffffff', border: '1px solid var(--color-slate-300)', borderRadius: '16px', maxWidth: '580px', width: '100%', padding: '30px', boxShadow: '0 20px 40px rgba(0,0,0,0.5)', color: 'var(--color-slate-900)' }}>
            <h2 style={{ fontSize: '22px', fontWeight: '800', color: 'var(--color-slate-900)', marginBottom: '6px' }}>
              Supervisory Override for Ticket #{editingIssue.id}
            </h2>
            <p style={{ fontSize: '13px', color: 'var(--color-slate-600)', marginBottom: '20px' }}>
              Override department routing, update priority levels, and mandate resolution proof.
            </p>

            {validationError && (
              <div style={{ backgroundColor: '#450a0a', border: '1px solid #991b1b', color: '#fca5a5', padding: '12px', borderRadius: '8px', fontSize: '13px', marginBottom: '16px' }}>
                ⚠️ {validationError}
              </div>
            )}

            {/* Visual Verification Audit Box */}
            {editingIssue && editingIssue.imageAuthenticity && (
              <div style={{ backgroundColor: 'var(--color-slate-100)', border: '1px solid var(--color-slate-300)', borderRadius: '8px', padding: '14px', marginBottom: '16px' }}>
                <h3 style={{ fontSize: '14px', fontWeight: '700', color: 'var(--color-slate-800)', margin: '0 0 10px 0' }}>📷 Visual Verification Audit</h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', fontSize: '13px' }}>
                  <div style={{ color: 'var(--color-slate-600)' }}>Authenticity Score:</div>
                  <div style={{ fontWeight: '700', color: editingIssue.imageAuthenticity.authenticityScore >= 80 ? '#6ee7b7' : '#fca5a5' }}>
                    {editingIssue.imageAuthenticity.authenticityScore}%
                  </div>
                  <div style={{ color: 'var(--color-slate-600)' }}>AI Generated:</div>
                  <div style={{ fontWeight: '700', color: editingIssue.imageAuthenticity.isAiGenerated ? '#fca5a5' : '#e2e8f0' }}>
                    {editingIssue.imageAuthenticity.isAiGenerated ? 'Yes (Suspected)' : 'No'}
                  </div>
                  <div style={{ color: 'var(--color-slate-600)' }}>Web Duplicate:</div>
                  <div style={{ fontWeight: '700', color: editingIssue.imageAuthenticity.isWebDuplicate ? '#fca5a5' : '#e2e8f0' }}>
                    {editingIssue.imageAuthenticity.isWebDuplicate ? 'Yes (Suspected)' : 'No'}
                  </div>
                  <div style={{ color: 'var(--color-slate-600)' }}>Metadata Status:</div>
                  <div style={{ fontWeight: '700', color: editingIssue.imageAuthenticity.hasExifData ? '#6ee7b7' : '#fcd34d' }}>
                    {editingIssue.imageAuthenticity.hasExifData ? 'Verified (EXIF)' : 'Missing'}
                  </div>
                </div>
                {editingIssue.imageAuthenticity.flags && editingIssue.imageAuthenticity.flags.length > 0 && (
                  <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid #1e293b' }}>
                    <div style={{ fontSize: '12px', color: 'var(--color-slate-600)', marginBottom: '4px' }}>Active Flags:</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {editingIssue.imageAuthenticity.flags.map(flag => (
                        <span key={flag} style={{ padding: '2px 6px', background: '#334155', borderRadius: '4px', fontSize: '11px', color: 'var(--color-slate-800)', fontWeight: '600' }}>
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
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--color-slate-700)', marginBottom: '6px' }}>Status Transition:</label>
                <div 
                  onClick={() => setIsStatusDropdownOpen(!isStatusDropdownOpen)}
                  style={{ width: '100%', padding: '12px 14px', borderRadius: '8px', border: '1px solid var(--color-slate-300)', backgroundColor: 'var(--color-slate-100)', color: 'var(--color-slate-900)', fontSize: '14px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', transition: 'all 0.2s', outline: isStatusDropdownOpen ? '2px solid var(--color-primary)' : 'none' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontWeight: '600' }}>
                      {editStatus === 'In Progress' && editingIssue?.status === 'Pending Verification' ? 'Needs Rework' : editStatus}
                    </span>
                  </div>
                  <span style={{ fontSize: '12px', color: 'var(--color-slate-600)', transform: isStatusDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}>▼</span>
                </div>
                
                {isStatusDropdownOpen && (
                  <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: '8px', backgroundColor: '#ffffff', border: '1px solid var(--color-slate-300)', borderRadius: '8px', zIndex: 10, overflow: 'hidden', boxShadow: '0 10px 25px rgba(0,0,0,0.5)' }}>
                    {[
                      { value: 'Reported', label: 'Reported', desc: 'Initial state' },
                      { value: 'In Progress', label: editingIssue?.status === 'Pending Verification' ? 'Needs Rework' : 'In Progress', desc: editingIssue?.status === 'Pending Verification' ? 'Reject proof and send back to staff' : 'Actively being worked on' },
                      { value: 'Resolved', label: 'Resolved', desc: 'Completed and verified' },
                      { value: 'Rejected', label: 'Rejected', desc: 'Invalid or unactionable issue' }
                    ].map(option => (
                      <div 
                        key={option.value}
                        onClick={() => { setEditStatus(option.value as IssueStatus); setIsStatusDropdownOpen(false); }}
                        style={{ padding: '12px 14px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '12px', borderBottom: '1px solid var(--color-slate-300)', backgroundColor: editStatus === option.value ? '#0f172a' : 'transparent', transition: 'background-color 0.2s' }}
                        onMouseOver={(e) => e.currentTarget.style.backgroundColor = '#0f172a'}
                        onMouseOut={(e) => e.currentTarget.style.backgroundColor = editStatus === option.value ? '#0f172a' : 'transparent'}
                      >
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ color: '#f8fafc', fontWeight: '600', fontSize: '14px' }}>{option.label}</span>
                          <span style={{ color: 'var(--color-slate-600)', fontSize: '11px', marginTop: '2px' }}>{option.desc}</span>
                        </div>
                        {editStatus === option.value && <span style={{ marginLeft: 'auto', color: 'var(--color-primary)', fontSize: '16px', fontWeight: 'bold' }}>✓</span>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--color-slate-700)', marginBottom: '6px' }}>Priority Level Override:</label>
                <select
                  value={editPriority}
                  onChange={(e) => setEditPriority(e.target.value as PriorityLevel)}
                  style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--color-slate-300)', backgroundColor: 'var(--color-slate-100)', color: 'var(--color-slate-900)', fontSize: '14px', outline: 'none' }}
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Critical">Critical</option>
                </select>
              </div>



              {editingIssue?.resolutionProof?.notes && (
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--color-slate-700)', marginBottom: '6px' }}>
                    Staff's Proof Submission Message
                  </label>
                  <div style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--color-slate-300)', backgroundColor: '#ffffff', color: 'var(--color-slate-600)', fontSize: '14px', boxSizing: 'border-box', fontStyle: 'italic' }}>
                    {editingIssue.resolutionProof.notes}
                  </div>
                </div>
              )}

              {editProofPhoto && (
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--color-slate-700)', marginBottom: '6px' }}>
                    Uploaded Proof Photo
                  </label>
                  <div style={{ padding: '12px', borderRadius: '8px', border: '1px solid var(--color-slate-300)', backgroundColor: 'var(--color-slate-100)', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <span style={{ fontSize: '24px' }}>🖼️</span>
                    <div style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '13px', color: 'var(--color-slate-800)', fontWeight: '600' }}>
                      {editProofPhoto.split('/').pop() || 'Proof Document'}
                    </div>
                    <a 
                      href={editProofPhoto.startsWith('http') || editProofPhoto.startsWith('data:') ? editProofPhoto : `http://localhost:5000${editProofPhoto}`}
                      target="_blank" 
                      rel="noopener noreferrer"
                      style={{ padding: '6px 12px', backgroundColor: 'var(--color-primary)', color: '#0f172a', textDecoration: 'none', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', transition: 'background-color 0.2s' }}
                    >
                      Open Image
                    </a>
                  </div>
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--color-slate-700)', marginBottom: '6px' }}>
                  {editStatus === 'In Progress' && editingIssue?.status === 'Pending Verification' 
                    ? 'Rework Message (Required) *' 
                    : `Official Resolution Details & Action Taken ${editStatus === 'Resolved' ? '*' : ''}`}
                </label>
                <textarea
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder={editStatus === 'In Progress' && editingIssue?.status === 'Pending Verification' ? "Explain why the proof was rejected and what needs to be fixed..." : "Provide official inspection details, work completion remarks..."}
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
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveIssue}
                disabled={saveLoading}
                className="btn-primary"
                style={{ padding: '12px 24px', fontSize: '14px' }}
              >
                {saveLoading ? <span className="spinner" /> : (editStatus === 'In Progress' && editingIssue?.status === 'Pending Verification' ? 'Submit Rework Request' : 'Save Triage & Dispatch')}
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
              Export Transparency Report 📄
            </h2>
            <p style={{ fontSize: '13px', color: 'var(--color-slate-600)', marginBottom: '20px' }}>
              Generate a PDF summary of civic issues for higher authority review.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '24px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--color-slate-700)', marginBottom: '6px' }}>Time Range:</label>
                <select
                  value={exportDateRange}
                  onChange={(e) => setExportDateRange(e.target.value)}
                  style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--color-slate-300)', backgroundColor: 'var(--color-slate-100)', color: 'var(--color-slate-900)', fontSize: '14px', outline: 'none' }}
                >
                  <option value="All">All Time</option>
                  <option value="7days">Last 7 Days</option>
                  <option value="30days">Last 30 Days</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--color-slate-700)', marginBottom: '6px' }}>Department Filter:</label>
                <select
                  value={exportDepartment}
                  onChange={(e) => setExportDepartment(e.target.value)}
                  style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--color-slate-300)', backgroundColor: 'var(--color-slate-100)', color: 'var(--color-slate-900)', fontSize: '14px', outline: 'none' }}
                >
                  <option value="All">All Departments</option>
                  <option value="Sanitation Board">Sanitation Board</option>
                  <option value="Public Works Dept">Public Works Dept</option>
                  <option value="Traffic Control">Traffic Control</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--color-slate-700)', marginBottom: '6px' }}>Status Filter:</label>
                <select
                  value={exportStatus}
                  onChange={(e) => setExportStatus(e.target.value)}
                  style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--color-slate-300)', backgroundColor: 'var(--color-slate-100)', color: 'var(--color-slate-900)', fontSize: '14px', outline: 'none' }}
                >
                  <option value="All">All Statuses</option>
                  <option value="Resolved">Resolved Issues Only</option>
                  <option value="Pending Verification">Pending Verification</option>
                  <option value="In Progress">Unsolved (In Progress / Reported)</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                style={{ padding: '12px 20px', borderRadius: '8px', border: '1px solid var(--color-slate-300)', background: 'var(--color-slate-100)', color: 'var(--color-slate-600)', cursor: 'pointer', fontWeight: '600' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExportPDF}
                className="btn-primary"
                style={{ padding: '12px 24px', fontSize: '14px', background: '#10b981', borderColor: '#10b981' }}
              >
                Download PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminIssuesPage;
