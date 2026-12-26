import { useState, useEffect, useCallback } from 'react';
import {
  HelpCircle,
  Search,
  BookOpen,
  MessageSquare,
  ShieldCheck,
  Send,
  ChevronDown,
  Zap,
  Loader2,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Ticket,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getSupportTickets, createSupportTicket } from '../services/api';

const FAQS = [
  {
    q: 'How does PrivyLens calculate privacy trust scores?',
    a: 'PrivyLens AI uses a multi-dimensional weighted rubric covering 6 core pillars: Data Collection, Third-Party Sharing, Tracking & Cookies, Data Retention, User Deletion Rights, and Security & Encryption. Penalties are assigned for broad ambiguous language, perpetual data retention, and third-party advertising brokers.',
  },
  {
    q: 'How does the Chrome Extension companion work?',
    a: 'The PrivyLens Chrome Extension runs a lightweight in-page content script that scans web addresses and DOM headers for privacy policies and predatory cookie banners. It displays a non-intrusive floating card in an isolated Shadow DOM so host website styles are never broken.',
  },
  {
    q: 'What are Privacy Personas and how do they change results?',
    a: 'Personas adjust the severity weights of red flags. For example, the Student persona flags proctoring telemetry and EdTech data collection heavily, while the Parent persona prioritizes COPPA compliance and location tracking.',
  },
  {
    q: 'Are my uploaded PDF documents private and safe?',
    a: 'Yes. Documents uploaded for analysis are processed transiently in memory for clause segmentation and vectorization. They are not stored permanently or shared with public LLM corpora.',
  },
  {
    q: 'How does Policy Version Monitoring detect changes?',
    a: 'The monitoring engine performs automated weekly headless scrapes of watched privacy policies, runs diff hash algorithms, and classifies revisions into additions, removals, and severity modifications.',
  },
];

const CATEGORIES = [
  'General',
  'Policy Parsing',
  'Monitoring & Alerts',
  'Chrome Extension',
  'Feature Request',
  'Account & Security',
];

const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];

const STATUS_BADGE = {
  Open: 'bg-primary/10 text-primary border-primary/20',
  'In Progress': 'bg-amber-500/10 text-amber-500 border-amber-500/20',
  Resolved: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
};

const HelpSupport = () => {
  const { user } = useAuth();
  const [openFaq, setOpenFaq] = useState(0);
  const [search, setSearch] = useState('');

  // Form state
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketCategory, setTicketCategory] = useState('General');
  const [ticketPriority, setTicketPriority] = useState('Medium');
  const [ticketDescription, setTicketDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState('');
  const [formError, setFormError] = useState('');

  // Tickets list state
  const [tickets, setTickets] = useState([]);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [ticketsError, setTicketsError] = useState('');

  const fetchTickets = useCallback(async () => {
    setLoadingTickets(true);
    setTicketsError('');
    try {
      const res = await getSupportTickets();
      setTickets(res?.data?.tickets || []);
    } catch (err) {
      setTicketsError(err?.response?.data?.message || 'Failed to load your support tickets.');
      setTickets([]);
    } finally {
      setLoadingTickets(false);
    }
  }, []);

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  const filteredFaqs = FAQS.filter(
    (f) => f.q.toLowerCase().includes(search.toLowerCase()) || f.a.toLowerCase().includes(search.toLowerCase())
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSubmittedMsg('');

    const trimmedSubject = ticketSubject.trim();
    const trimmedDesc = ticketDescription.trim();

    if (trimmedSubject.length < 3) {
      setFormError('Subject must be at least 3 characters long.');
      return;
    }
    if (trimmedDesc.length < 10) {
      setFormError('Description must be at least 10 characters long.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await createSupportTicket({
        subject: trimmedSubject,
        description: trimmedDesc,
        category: ticketCategory,
        priority: ticketPriority,
      });

      const created = res?.data?.ticket;
      if (!created) {
        throw new Error('Ticket creation was not confirmed by server.');
      }

      setTickets((prev) => [created, ...prev]);
      setTicketSubject('');
      setTicketDescription('');
      setTicketCategory('General');
      setTicketPriority('Medium');
      setSubmittedMsg(`Ticket #${created.id.slice(0, 8)} submitted and saved! Status: ${created.status}`);
      setTimeout(() => setSubmittedMsg(''), 5000);
    } catch (err) {
      setFormError(err?.response?.data?.message || err.message || 'Failed to submit support ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-fade-in pb-12">
      {/* Header */}
      <div className="text-center max-w-2xl mx-auto">
        <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-3">
          <HelpCircle className="w-6 h-6" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary">
          Help & Support Center
        </h1>
        <p className="text-xs sm:text-sm text-text-secondary mt-1.5">
          Everything you need to know about analyzing policies, using the Chrome extension, and managing privacy intelligence.
        </p>
      </div>

      {/* Quick Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-card border border-border rounded-2xl p-5 shadow-sm space-y-2">
          <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <BookOpen className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-bold text-text-primary">Documentation</h3>
          <p className="text-xs text-text-secondary leading-relaxed">
            Detailed guides on persona setups, API key generation, and export formats.
          </p>
        </div>

        <div className="bg-card border border-border rounded-2xl p-5 shadow-sm space-y-2">
          <div className="w-8 h-8 rounded-xl bg-secondary/10 text-secondary flex items-center justify-center">
            <Zap className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-bold text-text-primary">Extension Setup</h3>
          <p className="text-xs text-text-secondary leading-relaxed">
            Learn how to load unpacked extension in Chrome, Edge, and Brave browsers.
          </p>
        </div>

        <div className="bg-card border border-border rounded-2xl p-5 shadow-sm space-y-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-bold text-text-primary">System Status</h3>
          <p className="text-xs text-text-secondary leading-relaxed">
            All AI audit engines, scrapers, and monitoring services are operational.
          </p>
        </div>
      </div>

      {/* FAQs Section */}
      <div className="bg-card border border-border rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-text-primary">Frequently Asked Questions</h2>
            <p className="text-xs text-text-secondary">Quick answers to common privacy analysis questions</p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-tertiary" />
            <input
              type="text"
              placeholder="Filter questions..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl bg-background border border-border text-text-primary placeholder:text-text-tertiary focus:outline-hidden focus:border-primary/50"
            />
          </div>
        </div>

        <div className="space-y-3">
          {filteredFaqs.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={idx}
                className="border border-border rounded-xl overflow-hidden bg-background/50 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                  className="w-full p-4 text-left flex items-center justify-between gap-3 cursor-pointer hover:bg-card-hover transition-colors"
                >
                  <span className="text-xs sm:text-sm font-bold text-text-primary">{faq.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-text-tertiary transition-transform duration-200 shrink-0 ${
                      isOpen ? 'rotate-180 text-primary' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-4 pb-4 text-xs text-text-secondary leading-relaxed border-t border-border/40 pt-3">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Contact Support Ticket Form */}
      <div className="bg-card border border-border rounded-2xl p-6 sm:p-8 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-text-primary flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-primary" />
              Contact Privacy Support Team
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Have a question, encountered an unparsed legal policy, or want to suggest an AI rule? Send us a ticket.
            </p>
          </div>
          {user?.email && (
            <span className="text-[11px] font-medium text-text-tertiary bg-background px-3 py-1 rounded-xl border border-border">
              Submitting as: <strong className="text-text-primary">{user.name || user.email}</strong> ({user.email})
            </span>
          )}
        </div>

        {formError && (
          <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-bold text-text-secondary">Subject</label>
            <input
              type="text"
              required
              placeholder="e.g. Issue parsing Instagram 2026 update"
              value={ticketSubject}
              onChange={(e) => setTicketSubject(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl bg-background border border-border text-text-primary placeholder:text-text-tertiary focus:outline-hidden focus:border-primary/50"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-text-secondary">Category</label>
              <select
                value={ticketCategory}
                onChange={(e) => setTicketCategory(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-background border border-border text-text-primary focus:outline-hidden focus:border-primary/50 cursor-pointer"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-text-secondary">Priority</label>
              <select
                value={ticketPriority}
                onChange={(e) => setTicketPriority(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-background border border-border text-text-primary focus:outline-hidden focus:border-primary/50 cursor-pointer"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-text-secondary">Description</label>
            <textarea
              required
              rows={4}
              placeholder="Describe your question or issue in detail (at least 10 characters)..."
              value={ticketDescription}
              onChange={(e) => setTicketDescription(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl bg-background border border-border text-text-primary placeholder:text-text-tertiary focus:outline-hidden focus:border-primary/50 resize-none"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            {submittedMsg ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-500 bg-emerald-500/10 px-3 py-1.5 rounded-xl border border-emerald-500/20">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {submittedMsg}
              </span>
            ) : <div />}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-dark transition-all shadow-sm cursor-pointer ml-auto disabled:opacity-50"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              {submitting ? 'Submitting...' : 'Submit Ticket'}
            </button>
          </div>
        </form>
      </div>

      {/* My Support Tickets Section */}
      <div className="bg-card border border-border rounded-2xl p-6 sm:p-8 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-text-primary flex items-center gap-2">
              <Ticket className="w-5 h-5 text-primary" />
              My Support Tickets
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Track the status of your submitted support requests stored in PostgreSQL
            </p>
          </div>
          <span className="text-xs font-bold text-text-tertiary bg-background px-3 py-1 rounded-xl border border-border">
            {tickets.length} Total
          </span>
        </div>

        {ticketsError && (
          <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{ticketsError}</span>
          </div>
        )}

        {loadingTickets ? (
          <div className="flex items-center justify-center py-10 gap-2 text-xs text-text-secondary">
            <Loader2 className="w-4 h-4 animate-spin text-primary" />
            <span>Loading your support tickets...</span>
          </div>
        ) : tickets.length === 0 ? (
          <div className="p-8 rounded-xl bg-background border border-border text-center text-xs text-text-secondary">
            You have not submitted any support tickets yet.
          </div>
        ) : (
          <div className="space-y-3">
            {tickets.map((t) => (
              <div
                key={t.id}
                className="p-4 rounded-xl bg-background border border-border space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-text-primary">{t.subject}</h3>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-card border border-border text-text-secondary">
                      {t.category}
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-card border border-border text-text-secondary">
                      {t.priority} Priority
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                        STATUS_BADGE[t.status] || STATUS_BADGE.Open
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-text-secondary leading-relaxed">{t.description}</p>
                <div className="flex items-center gap-1.5 text-[11px] text-text-tertiary">
                  <Clock className="w-3 h-3" />
                  <span>Submitted {new Date(t.created_at).toLocaleString()}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default HelpSupport;
