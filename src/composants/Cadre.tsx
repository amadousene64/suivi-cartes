import { ChoixTheme, ThemesMobile } from './Theme';
import { prechargerOcr } from '../lib/ocr/ocrCni';
import { useQuery } from '@tanstack/react-query';
import {
  Archive, Bell, Clock, CreditCard, Download, FileText, House, List, ClipboardList, LogOut, Menu, Package, PackageCheck, PencilLine,
  Search, Settings, Upload, UserPlus, UserSearch, Users, UsersRound, type LucideIcon,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { dateHeure, ROLES } from '../lib/format';
import { CHANGEMENT_FILE, enAttente, synchroniser } from '../lib/horsLigne';
import { useProfil, useSession } from '../lib/session';
import type { Role } from '../lib/types';
import { Bouton, Fenetre, useMessage, Vide } from './ui';

type Entree = [chemin: string, libelle: string, icone: LucideIcon];

const COMMUN: Entree[] = [['/recherche', 'Rechercher un bénéficiaire', UserSearch]];
const GESTION: Entree[] = [
  ['/', 'Tableau de bord', House],
  ['/receptions', 'Réception des productions', PackageCheck],
  ['/distribution', 'Distribution des cartes', Package],
  ['/suivi-enrolements', 'Suivi des enrôlements', UserPlus],
  ...COMMUN,
];
const ADMINISTRATION: Entree[] = [
  ['/historique', 'Historique des imports', List],
  ['/reclamations', 'Réclamations', ClipboardList],
  ['/decharges', 'Décharges', FileText],
  ['/archives', 'Archivage', Archive],
  ['/utilisateurs', 'Utilisateurs', Users],
  ['/parametres', 'Relances et paramètres', Settings],
  ['/journal', "Journal d'activité", Clock],
];

const MENUS: Record<Role, Entree[]> = {
  ADMIN: [...GESTION, ['/imports', 'Importer une production', Upload], ...ADMINISTRATION],
  CARTES_SUPERVISEUR: [...GESTION, ...ADMINISTRATION],
  CARTES_DISTRIBUTION: [...GESTION, ['/decharges', 'Décharges', FileText]],
  CARTES_AGENT: [
    ['/', 'Tableau de bord', House],
    ['/enrolements/nouveau', 'Nouvel enrôlement', UserPlus],
    ['/enrolements', 'Mes enrôlements', List],
    ['/mes-cartes', 'Mes cartes', CreditCard],
    ['/inconnues', 'Cartes « Inconnu »', Search],
    ['/mes-groupes', 'Mes enrôlements de groupe', UsersRound],
    ['/reclamations/nouvelle', 'Nouvelle réclamation', PencilLine],
    ['/reclamations', 'Mes réclamations', ClipboardList],
    ...COMMUN,
    ['/decharges', 'Décharges', FileText],
  ],
  CARTES_TSI: [
    ['/', 'Tableau de bord', House],
    ['/reclamations', 'Réclamations à traiter', ClipboardList],
    ['/mes-cartes', 'Mes cartes', CreditCard],
    ['/inconnues', 'Cartes « Inconnu »', Search],
    ['/mes-groupes', 'Mes enrôlements de groupe', UsersRound],
    ...COMMUN,
    ['/decharges', 'Décharges', FileText],
  ],
};

/** Raccourcis du bas de l'écran sur téléphone ; le reste est dans « Menu ». */
const ONGLETS: Record<Role, Entree[]> = {
  ADMIN: [['/', 'Accueil', House], ['/distribution', 'Cartes', Package], ['/recherche', 'Chercher', UserSearch], ['/reclamations', 'Réclam.', ClipboardList]],
  CARTES_SUPERVISEUR: [['/', 'Accueil', House], ['/distribution', 'Cartes', Package], ['/recherche', 'Chercher', UserSearch], ['/reclamations', 'Réclam.', ClipboardList]],
  CARTES_DISTRIBUTION: [['/', 'Accueil', House], ['/distribution', 'Cartes', Package], ['/recherche', 'Chercher', UserSearch], ['/decharges', 'Décharges', FileText]],
  CARTES_AGENT: [['/', 'Accueil', House], ['/enrolements/nouveau', 'Enrôler', UserPlus], ['/mes-cartes', 'Cartes', CreditCard], ['/reclamations/nouvelle', 'Réclamer', PencilLine]],
  CARTES_TSI: [['/', 'Accueil', House], ['/reclamations', 'À traiter', ClipboardList], ['/mes-cartes', 'Cartes', CreditCard], ['/recherche', 'Chercher', UserSearch]],
};

interface InviteInstallation extends Event {
  prompt: () => Promise<void>;
}

function Liens({ entrees, onChoix }: { entrees: Entree[]; onChoix?: () => void }) {
  return entrees.map(([chemin, libelle, Icone]) => (
    <NavLink key={chemin} to={chemin} end={chemin === '/' || entrees.some(([c]) => c !== chemin && c.startsWith(`${chemin}/`))} onClick={onChoix}>
      <Icone size={19} /> {libelle}
    </NavLink>
  ));
}

export function Cadre({ children }: { children: ReactNode }) {
  const { compte, est } = useProfil();
  const { fermer } = useSession();
  const message = useMessage();
  const { pathname } = useLocation();
  const [menu, setMenu] = useState(false);
  const [boite, setBoite] = useState(false);
  const [sortie, setSortie] = useState(false);
  const [enLigne, setEnLigne] = useState(navigator.onLine);
  const [attente, setAttente] = useState(0);
  const [invite, setInvite] = useState<InviteInstallation | null>(null);
  const entrees = MENUS[compte.role];
  const titre = [...entrees].sort((a, b) => b[0].length - a[0].length)
    .find(([c]) => (c === '/' ? pathname === '/' : pathname.startsWith(c)))?.[1] ?? 'Suivi des cartes';

  // Agents de terrain : le module de lecture des CNI est téléchargé d'avance, pour lire hors connexion.
  useEffect(() => {
    if (est('CARTES_AGENT', 'CARTES_TSI', 'CARTES_DISTRIBUTION')) prechargerOcr();
  }, [est]);

  useEffect(() => {
    const proposer = (e: Event) => {
      e.preventDefault();
      setInvite(e as InviteInstallation);
    };
    window.addEventListener('beforeinstallprompt', proposer);
    return () => window.removeEventListener('beforeinstallprompt', proposer);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  // Les enrôlements en attente partent à l'ouverture, au retour du réseau, puis toutes les minutes.
  useEffect(() => {
    const agent = compte.role === 'CARTES_AGENT';
    const compter = () => void enAttente(compte.id).then((l) => setAttente(l.length));
    const envoyer = async () => {
      setEnLigne(navigator.onLine);
      if (!agent || !navigator.onLine) return;
      const { envoyes, refuses } = await synchroniser(compte.id);
      if (envoyes) message(`${envoyes} enrôlement(s) envoyé(s).`);
      if (refuses) message(`${refuses} enrôlement(s) à corriger dans « Mes enrôlements ».`, true);
    };
    compter();
    void envoyer();
    const minuterie = setInterval(envoyer, 60_000);
    window.addEventListener('online', envoyer);
    window.addEventListener('offline', envoyer);
    window.addEventListener(CHANGEMENT_FILE, compter);
    return () => {
      clearInterval(minuterie);
      window.removeEventListener('online', envoyer);
      window.removeEventListener('offline', envoyer);
      window.removeEventListener(CHANGEMENT_FILE, compter);
    };
  }, [compte.id, compte.role, message]);

  const installer = invite && (
    <button type="button" className="installer" onClick={() => void invite.prompt().then(() => setInvite(null))}>
      <Download size={19} /> Installer l'application
    </button>
  );
  const quitter = () => (attente ? setSortie(true) : fermer());

  return (
    <div className="cadre-app">
      <nav className="menu" aria-label="Menu principal">
        <div className="marque">
          <img src="/icone-192.png" alt="" />
          <span>Suivi des cartes<small>SEN-CSU</small></span>
        </div>
        <Liens entrees={entrees} />
        {installer}
      </nav>
      <div>
        <div className="barre">
          <img className="logo" src="/icone-192.png" alt="" />
          <span className="titre">{titre}</span>
          <ChoixTheme />
          <Cloche onOuvrir={() => setBoite(true)} />
          <span className="qui">{compte.nomComplet}<small>{ROLES[compte.role]}</small></span>
          <Bouton className="deconnexion" icone={<LogOut size={17} />} onClick={quitter}>Déconnexion</Bouton>
        </div>
        {!enLigne && (
          <div className="hors-ligne" role="status">
            Hors connexion{est('CARTES_AGENT') ? ' : vous pouvez saisir des enrôlements, ils seront envoyés au retour du réseau.' : '.'}
          </div>
        )}
        <main>{children}</main>
      </div>
      <nav className="onglets-bas" aria-label="Raccourcis">
        {ONGLETS[compte.role].map(([chemin, libelle, Icone]) => (
          <NavLink key={chemin} to={chemin} end={chemin === '/'}><Icone size={22} />{libelle}</NavLink>
        ))}
        <button type="button" onClick={() => setMenu(true)}><Menu size={22} />Menu</button>
      </nav>
      {menu && (
        <Fenetre titre={compte.nomComplet} onFermer={() => setMenu(false)}
          pied={<Bouton icone={<LogOut size={17} />} onClick={() => { setMenu(false); quitter(); }}>Déconnexion</Bouton>}>
          <nav className="menu mobile"><Liens entrees={entrees} onChoix={() => setMenu(false)} />{installer}</nav>
          <ThemesMobile />
        </Fenetre>
      )}
      {boite && <BoiteNotifications onFermer={() => setBoite(false)} />}
      {sortie && (
        <Fenetre titre="Enrôlements pas encore envoyés" onFermer={() => setSortie(false)} pied={
          <>
            <Bouton onClick={fermer}>Me déconnecter quand même</Bouton>
            <Bouton variante="plein" onClick={() => setSortie(false)}>Rester connecté</Bouton>
          </>
        }>
          <p>{attente} enrôlement(s) sont encore sur cet appareil. Ils y resteront, et partiront quand vous vous reconnecterez ici avec votre compte.</p>
        </Fenetre>
      )}
    </div>
  );
}

// ── Notifications ──

interface Boite {
  nonLues: number;
  messages: { id: string; date: string; message: string; lien: string | null; lue: boolean }[];
}

const useBoite = () =>
  useQuery({ queryKey: ['notifications'], queryFn: () => api.lire<Boite>('/notifications'), refetchInterval: 60_000 });

function Cloche({ onOuvrir }: { onOuvrir: () => void }) {
  const nonLues = useBoite().data?.nonLues ?? 0;
  return (
    <button type="button" className="cloche" onClick={onOuvrir} aria-label={nonLues ? `${nonLues} notifications non lues` : 'Notifications'}>
      <Bell size={22} />
      {nonLues > 0 && <b>{nonLues > 99 ? '99+' : nonLues}</b>}
    </button>
  );
}

function BoiteNotifications({ onFermer }: { onFermer: () => void }) {
  const naviguer = useNavigate();
  const { data, refetch } = useBoite();
  // Lues à la fermeture : les nouvelles restent en gras tant que la fenêtre est ouverte.
  const fermer = () => {
    if (data?.nonLues) void api.poster('/notifications/lues').then(() => refetch(), () => undefined);
    onFermer();
  };
  return (
    <Fenetre titre="Notifications" onFermer={fermer}>
      <div>
        {data?.messages.map((m) => (
          <button type="button" key={m.id} className={m.lue ? 'notification' : 'notification nouvelle'}
            onClick={() => { fermer(); if (m.lien) naviguer(m.lien); }}>
            {m.message}<small>{dateHeure(m.date)}</small>
          </button>
        ))}
        {!data?.messages.length && <Vide>Aucune notification.</Vide>}
      </div>
    </Fenetre>
  );
}
