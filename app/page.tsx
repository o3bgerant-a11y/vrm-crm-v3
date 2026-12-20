'use client';

import { useEffect, useState } from 'react';
import { Home as DashboardIcon } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import Dashboard from '@/components/Dashboard';
import ControleLeads from '@/components/ControleLeads';
import LeadsAVenir from '@/components/LeadsAVenir';
import CommissionsJV from '@/components/CommissionsJV';
import Planning from '@/components/Planning';
import Parametres from '@/components/Parametres';
import { supabase } from '@/lib/supabase';
import {
  Agences,
  Agents,
  ObjectifsMensuels,
  Remuneration,
  Leads,
  RapportSemaine,
  Ventes,
  Garanties,
  Messages,
  Documents,
  Stats
} from '@/components/Pages';

type CurrentAgent = {
  id: number;
  full_name: string;
  email: string | null;
  role: string | null;
  account_type: string | null;
  agency_id: number | null;
  auth_user_id: string | null;
};

const titles: Record<string, string> = {
  dashboard: 'Tableau de bord',
  planning: 'Planning Benoît',
  agences: 'Agences',
  agents: 'Agents commerciaux',
  'objectifs-mensuels': 'Objectifs mensuels',
  remuneration: 'Rémunération',
  leads: 'Leads',
  'leads-a-venir': 'Leads à venir',
  'controle-leads': 'Contrôle leads',
  'commissions-jv': 'Commissions JV',
  'rapport-semaine': 'Rapport semaine',
  ventes: 'Ventes véhicules',
  garanties: 'Garanties',
  messages: 'Messages Direction',
  documents: 'Documents',
  stats: 'Statistiques',
  parametres: 'Paramètres CRM',
};

export default function Home() {
  const [active, setActive] = useState('dashboard');
  const [currentAgent, setCurrentAgent] = useState<CurrentAgent | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [documentsNotificationCount, setDocumentsNotificationCount] = useState(0);
  const [messagesNotificationCount, setMessagesNotificationCount] = useState(0);
  const [showWelcomeAnimation, setShowWelcomeAnimation] = useState(false);

  const isResponsable =
    currentAgent?.account_type === 'responsable' ||
    currentAgent?.role === 'patron' ||
    currentAgent?.role === 'responsable';

  const canSeeBloisUpcoming = currentAgent?.agency_id === 1 || currentAgent?.role === 'patron' || (isResponsable && currentAgent?.agency_id === null);

  function firstName(fullName: string | null | undefined) {
    if (!fullName) return '';
    return fullName.trim().split(' ')[0] || fullName;
  }

  async function loadCurrentUser(showWelcome = false) {
    setLoadingUser(true);

    const { data: userData, error: userError } = await supabase.auth.getUser();

    if (userError || !userData.user) {
      setCurrentAgent(null);
      setLoadingUser(false);
      return;
    }

    const { data: profileData, error: profileError } = await supabase
      .from('profiles')
      .select('id, user_id, full_name, email, role, agency_id, agent_id, status, is_admin')
      .eq('user_id', userData.user.id)
      .maybeSingle();

    if (profileError) {
      console.error('Erreur recherche profil:', profileError);
      setCurrentAgent(null);
      setLoadingUser(false);
      return;
    }

    if (!profileData || profileData.status !== 'active') {
      console.error('Profil introuvable ou inactif:', profileData);
      setCurrentAgent(null);
      setLoadingUser(false);
      return;
    }

    const isProfileResponsable =
      profileData.is_admin === true ||
      profileData.role === 'patron' ||
      profileData.role === 'responsable';

    const agent: CurrentAgent = {
      id: Number(profileData.agent_id || profileData.id),
      full_name: profileData.full_name || userData.user.email || 'Utilisateur',
      email: profileData.email || userData.user.email || null,
      role: profileData.role || null,
      account_type: isProfileResponsable ? 'responsable' : 'agent',
      agency_id: profileData.agency_id ? Number(profileData.agency_id) : null,
      auth_user_id: profileData.user_id || userData.user.id,
    };

    setCurrentAgent(agent);

    if (agent && showWelcome) {
      setShowWelcomeAnimation(true);
    }

    setLoadingUser(false);
  }

  async function loadNotifications(agent: CurrentAgent | null) {
    if (!agent) {
      setDocumentsNotificationCount(0);
      setMessagesNotificationCount(0);
      return;
    }

    const responsableMode =
      agent.account_type === 'responsable' ||
      agent.role === 'patron' ||
      agent.role === 'responsable';

    const { data: documentsData, error: documentsError } = await supabase
      .from('agent_documents')
      .select('*')
      .order('created_at', { ascending: false });

    if (documentsError) {
      console.error('Erreur chargement notifications documents:', documentsError);
      setDocumentsNotificationCount(0);
    } else {
      const documents = documentsData || [];

      const count = documents.filter((doc: any) => {
        const status = doc.document_status || 'nouveau';
        const isNew = status === 'nouveau';

        if (!isNew) return false;

        if (responsableMode) {
          return doc.sent_to_responsable === true || doc.target_type === 'responsable';
        }

        if (doc.sent_to_responsable === true || doc.target_type === 'responsable') {
          return false;
        }

        if (doc.target_type === 'all' || !doc.target_type) return true;
        if (doc.target_type === 'agency') return Number(doc.agency_id) === Number(agent.agency_id);
        if (doc.target_type === 'agent') return Number(doc.agent_id) === Number(agent.id);

        return false;
      }).length;

      setDocumentsNotificationCount(count);
    }

    const { data: messagesData, error: messagesError } = await supabase
      .from('direction_messages')
      .select('*')
      .order('created_at', { ascending: false });

    if (messagesError) {
      console.error('Erreur chargement notifications messages:', messagesError);
      setMessagesNotificationCount(0);
    } else {
      const messages = messagesData || [];

      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const count = messages.filter((message: any) => {
        if (responsableMode) return false;

        const createdAt = message.created_at ? new Date(message.created_at) : null;
        const isRecent = createdAt ? createdAt >= sevenDaysAgo : true;

        if (!isRecent) return false;

        if (message.target_type === 'all' || !message.target_type) return true;
        if (message.target_type === 'agency') return Number(message.agency_id) === Number(agent.agency_id);
        if (message.target_type === 'agent') return Number(message.agent_id) === Number(agent.id);

        return false;
      }).length;

      setMessagesNotificationCount(count);
    }
  }

  useEffect(() => {
    loadCurrentUser(false);
  }, []);

  useEffect(() => {
    if (!currentAgent) return;

    loadNotifications(currentAgent);

    const interval = setInterval(() => {
      loadNotifications(currentAgent);
    }, 30000);

    return () => clearInterval(interval);
  }, [currentAgent]);

  useEffect(() => {
    if (!currentAgent) return;

    if (!isResponsable && ['agences', 'agents', 'objectifs-mensuels', 'controle-leads', 'commissions-jv'].includes(active)) {
      setActive('dashboard');
    }
  }, [currentAgent, isResponsable, active]);

  useEffect(() => {
    if (!showWelcomeAnimation) return;

    const timer = setTimeout(() => {
      setShowWelcomeAnimation(false);
    }, 4500);

    return () => clearTimeout(timer);
  }, [showWelcomeAnimation]);

  async function signIn() {
    if (!loginEmail.trim() || !loginPassword.trim()) {
      setLoginError('Indique ton email et ton mot de passe.');
      return;
    }

    setLoginLoading(true);
    setLoginError('');

    const { error } = await supabase.auth.signInWithPassword({
      email: loginEmail.trim(),
      password: loginPassword,
    });

    if (error) {
      console.error('Erreur connexion:', error);
      setLoginError('Connexion impossible. Vérifie l’email et le mot de passe.');
    } else {
      await loadCurrentUser(true);
    }

    setLoginLoading(false);
  }

  async function signOut() {
    await supabase.auth.signOut();
    setCurrentAgent(null);
    setLoginEmail('');
    setLoginPassword('');
    setDocumentsNotificationCount(0);
    setMessagesNotificationCount(0);
    setShowWelcomeAnimation(false);
    setActive('dashboard');
  }

  if (loadingUser) {
    return (
      <div className="app">
        <main className="main">
          <div className="card">
            <h2>Chargement du compte...</h2>
            <p className="muted">Vérification du profil connecté.</p>
          </div>
        </main>
      </div>
    );
  }

  if (!currentAgent) {
    return (
      <div className="app">
        <main className="main">
          <div className="card" style={{ maxWidth: 520 }}>
            <h2>Connexion CRM</h2>
            <p className="muted">
              Connecte-toi avec ton compte Responsable ou Agent.
            </p>

            <div style={{ display: 'grid', gap: 10, marginTop: 18 }}>
              <input
                type="email"
                placeholder="Email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
              />

              <input
                type="password"
                placeholder="Mot de passe"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') signIn();
                }}
              />

              {loginError && (
                <p style={{ color: '#ff6b6b', fontWeight: 700 }}>
                  {loginError}
                </p>
              )}

              <button className="btn" onClick={signIn} disabled={loginLoading}>
                {loginLoading ? 'Connexion...' : 'Se connecter'}
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="app">
      {showWelcomeAnimation && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            background: 'radial-gradient(circle at top, rgba(37,99,235,.95) 0, rgba(7,17,31,.96) 45%, rgba(2,6,23,.98) 100%)',
            backdropFilter: 'blur(14px)',
            animation: 'welcomeFadeOut 4.5s ease-in-out forwards',
          }}
        >
          <div
            style={{
              width: 'min(520px, 94vw)',
              borderRadius: 30,
              padding: '34px 28px',
              textAlign: 'center',
              background: 'rgba(15,23,42,.82)',
              border: '1px solid rgba(255,255,255,.14)',
              boxShadow: '0 26px 80px rgba(0,0,0,.38)',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                position: 'absolute',
                top: 18,
                left: 28,
                fontSize: 28,
                animation: 'floatingIconOne 4.5s ease-in-out forwards',
              }}
            >
              🚗
            </div>

            <div
              style={{
                position: 'absolute',
                top: 26,
                right: 30,
                fontSize: 28,
                animation: 'floatingIconTwo 4.5s ease-in-out forwards',
              }}
            >
              💸
            </div>

            <div
              style={{
                position: 'absolute',
                bottom: 28,
                right: 46,
                fontSize: 28,
                animation: 'floatingIconThree 4.5s ease-in-out forwards',
              }}
            >
              👑
            </div>

            <div
              style={{
                width: 72,
                height: 72,
                margin: '0 auto 16px',
                borderRadius: 24,
                display: 'grid',
                placeItems: 'center',
                fontSize: 36,
                background: 'linear-gradient(135deg,#25c2ff,#2563eb)',
                boxShadow: '0 18px 40px rgba(37,99,235,.36)',
                animation: 'welcomeLogoPop 4.5s ease-in-out forwards',
              }}
            >
              🚗
            </div>

            <div
              style={{
                letterSpacing: 2,
                textTransform: 'uppercase',
                color: '#93c5fd',
                fontWeight: 900,
                fontSize: 14,
                marginBottom: 12,
              }}
            >
              Vroom Market CRM
            </div>

            <h1
              style={{
                margin: 0,
                fontSize: 'clamp(30px, 6vw, 46px)',
                lineHeight: 1.05,
                color: 'white',
              }}
            >
              Bonjour {firstName(currentAgent.full_name)} 👋
            </h1>

            <p
              style={{
                margin: '14px 0 0',
                color: '#cbd5e1',
                fontSize: 18,
                fontWeight: 600,
              }}
            >
              Prêt pour une belle journée de ventes ?
            </p>

            <div
              style={{
                margin: '24px auto 0',
                height: 8,
                width: '78%',
                borderRadius: 999,
                background: 'rgba(255,255,255,.12)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: '100%',
                  borderRadius: 999,
                  background: 'linear-gradient(90deg,#2563eb,#06b6d4,#34d399)',
                  animation: 'welcomeProgress 4.3s ease-in-out forwards',
                  transformOrigin: 'left',
                }}
              />
            </div>
          </div>

          <style>{`
            @keyframes welcomeFadeOut {
              0% { opacity: 1; }
              82% { opacity: 1; }
              100% { opacity: 0; visibility: hidden; }
            }

            @keyframes welcomeLogoPop {
              0% { transform: scale(.72); opacity: 0; }
              14% { transform: scale(1.1); opacity: 1; }
              35% { transform: scale(1); opacity: 1; }
              100% { transform: scale(1); opacity: 1; }
            }

            @keyframes welcomeProgress {
              0% { transform: scaleX(0); }
              100% { transform: scaleX(1); }
            }

            @keyframes floatingIconOne {
              0% { transform: translateY(18px) rotate(-8deg); opacity: 0; }
              18% { opacity: 1; }
              100% { transform: translateY(-18px) rotate(8deg); opacity: 0; }
            }

            @keyframes floatingIconTwo {
              0% { transform: translateY(18px) rotate(12deg); opacity: 0; }
              18% { opacity: 1; }
              100% { transform: translateY(-24px) rotate(-12deg); opacity: 0; }
            }

            @keyframes floatingIconThree {
              0% { transform: translateY(18px) rotate(6deg); opacity: 0; }
              18% { opacity: 1; }
              100% { transform: translateY(-18px) rotate(-6deg); opacity: 0; }
            }
          `}</style>
        </div>
      )}

      <Sidebar
        active={active}
        setActive={setActive}
        isResponsable={isResponsable}
        canSeeBloisUpcoming={canSeeBloisUpcoming}
        documentsNotificationCount={documentsNotificationCount}
        messagesNotificationCount={messagesNotificationCount}
        onSignOut={signOut}
      />

      <main className="main">
        <div className="top crm-page-header">
          <div className="crm-page-heading">
            <h2>
              {active === 'dashboard' && (
                <DashboardIcon
                  size={24}
                  aria-hidden="true"
                  style={{ verticalAlign: 'middle', marginRight: 8 }}
                />
              )}
              {titles[active]}
            </h2>
            <p>
              CRM V3 Vroom Market — {currentAgent.full_name} — {isResponsable ? 'Responsable' : 'Agent commercial'}
            </p>
          </div>

          <img
            className="crm-page-logo"
            src="/vroom-market-logo.svg"
            alt="Vroom Market"
            width={156}
            height={76}
          />

          <div className="filters">
            <button onClick={signOut}>
              Déconnexion
            </button>
          </div>
        </div>

        {active === 'dashboard' && (
          <Dashboard
            currentAgent={currentAgent}
            isResponsable={isResponsable}
          />
        )}

        {active === 'planning' && (
          <Planning
            currentAgent={currentAgent}
            isResponsable={isResponsable}
          />
        )}

        {isResponsable && active === 'agences' && <Agences />}
        {isResponsable && active === 'agents' && <Agents />}
        {isResponsable && active === 'objectifs-mensuels' && <ObjectifsMensuels />}
        {active === 'remuneration' && (
          <Remuneration
            currentAgent={currentAgent}
            isResponsable={isResponsable}
          />
        )}
        {active === 'leads' && (
          <Leads
            currentAgent={currentAgent}
            isResponsable={isResponsable}
          />
        )}
        {canSeeBloisUpcoming && active === 'leads-a-venir' && <LeadsAVenir />}
        {isResponsable && active === 'controle-leads' && (
          <ControleLeads />
        )}
        {isResponsable && active === 'commissions-jv' && <CommissionsJV />}
        {active === 'rapport-semaine' && (
          <RapportSemaine
            currentAgent={currentAgent}
            isResponsable={isResponsable}
          />
        )}
        {active === 'ventes' && <Ventes currentAgent={currentAgent} isResponsable={isResponsable} />}
        {active === 'garanties' && <Garanties />}
        {active === 'messages' && (
          <Messages
            currentAgent={currentAgent}
            isResponsable={isResponsable}
          />
        )}
        {active === 'documents' && (
          <Documents
            key={`documents-${currentAgent.id}-${isResponsable ? 'responsable' : 'agent'}`}
            currentAgent={currentAgent}
            isResponsable={isResponsable}
          />
        )}
        {active === 'stats' && <Stats />}
        {active === 'parametres' && <Parametres />}
      </main>
    </div>
  );
}
