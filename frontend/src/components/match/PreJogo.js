import { useState } from "react";
import { toast } from "sonner";
import { apiError } from "@/lib/api";
import FileField from "@/components/FileField";
import VenueLocation from "@/components/match/VenueLocation";
import { Mail, Loader2, Shirt, Save, FileText, Inbox, Phone } from "lucide-react";

function Section({ title, icon: Icon, children, testid }) {
  return (
    <div data-testid={testid} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-4 flex items-center gap-3 border-b border-slate-100 pb-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#0F3875]/10 text-[#0F3875]">
          <Icon className="h-5 w-5" />
        </span>
        <h3 className="font-heading text-base font-bold text-[#15407A] sm:text-lg">{title}</h3>
      </div>
      {children}
    </div>
  );
}

const inputCls =
  "w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#E5A93C]";

export default function PreJogo({ match, update, uploadFile, removeFile }) {
  const emptyKit = { outfield: { shirt: "", shorts: "", socks: "" }, gk: { shirt: "", shorts: "", socks: "" }, vests: "" };
  const [kits, setKits] = useState({ us: match.kit || emptyKit, them: match.kit_opponent || emptyKit });
  const [savingKit, setSavingKit] = useState(false);

  const [phone, setPhone] = useState({
    name: match.phone_contact?.name || "",
    role: match.phone_contact?.role || "",
    phone: match.phone_contact?.phone || "",
  });
  const [savingPhone, setSavingPhone] = useState(false);
  const hasPhone = !!((match.phone_contact?.name || "").trim() || (match.phone_contact?.phone || "").trim());

  const savePhone = async () => {
    setSavingPhone(true);
    try {
      await update({ phone_contact: { name: phone.name.trim(), role: phone.role.trim(), phone: phone.phone.trim() } });
      toast.success("Contacto telefónico guardado");
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setSavingPhone(false);
    }
  };

  const clearPhone = async () => {
    try {
      await update({ phone_contact: { name: "", role: "", phone: "" } });
      setPhone({ name: "", role: "", phone: "" });
      toast.success("Contacto removido");
    } catch (err) {
      toast.error(apiError(err));
    }
  };

  const setKitField = (side, group, field) => (e) =>
    setKits((k) => ({ ...k, [side]: { ...k[side], [group]: { ...k[side][group], [field]: e.target.value } } }));

  const saveKit = async () => {
    setSavingKit(true);
    try {
      await update({ kit: kits.us, kit_opponent: kits.them });
      toast.success("Cores guardadas");
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setSavingKit(false);
    }
  };

  const kitRow = (side, group, label) => (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
      <span className="flex items-center text-sm font-medium text-slate-600">{label}</span>
      <input data-testid={`kit-${side}-${group}-shirt`} className={inputCls} placeholder="Camisola" value={kits[side][group].shirt} onChange={setKitField(side, group, "shirt")} />
      <input data-testid={`kit-${side}-${group}-shorts`} className={inputCls} placeholder="Calções" value={kits[side][group].shorts} onChange={setKitField(side, group, "shorts")} />
      <input data-testid={`kit-${side}-${group}-socks`} className={inputCls} placeholder="Meias" value={kits[side][group].socks} onChange={setKitField(side, group, "socks")} />
    </div>
  );

  const isHome = match.home_away === "home";
  const kitSides = [
    { side: isHome ? "us" : "them", role: "Equipa da casa" },
    { side: isHome ? "them" : "us", role: "Equipa visitante" },
  ];
  const sideName = (side) => (side === "us" ? "SC Corral" : match.opponent || "Adversário");
  const photoField = (side) => (side === "us" ? "kit_photos" : "kit_photos_opponent");

  const kitBlock = ({ side, role }) => (
    <div key={side} data-testid={`kit-block-${side}`} className="rounded-xl border border-slate-200 p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-[#E5A93C]">{role}</p>
      <p className="mb-3 font-condensed text-lg font-bold uppercase text-slate-900">{sideName(side)}</p>
      <div className="space-y-3">
        {kitRow(side, "outfield", "Jogadores de campo")}
        {kitRow(side, "gk", "Guarda-redes")}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <span className="flex items-center text-sm font-medium text-slate-600">Coletes de jogo</span>
          <input data-testid={`kit-${side}-vests`} className={`${inputCls} sm:col-span-3`} placeholder="Cor dos coletes" value={kits[side].vests} onChange={(e) => setKits((k) => ({ ...k, [side]: { ...k[side], vests: e.target.value } }))} />
        </div>
      </div>
      <div className="mt-4 border-t border-slate-100 pt-4">
        <FileField
          files={match[photoField(side)] || []}
          onUpload={(f) => uploadFile(photoField(side), f)}
          onRemove={(id) => removeFile(photoField(side), id)}
          label={`Fotos do equipamento · ${sideName(side)}`}
          testid={`upload-kit-photos-${side}`}
        />
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Contacto com o adversário + comprovativo de email */}
      <Section title="Email à equipa adversária" icon={Mail} testid="section-email">
        <p className="mb-4 text-sm text-slate-500">
          Envia o email à equipa adversária pelo teu email habitual e anexa aqui o <strong>PDF ou print (imagem)</strong> do
          email enviado, como comprovativo.
        </p>
        {(match.opponent_email || match.opponent_address) && (
          <div data-testid="opponent-contacts" className="mb-4 rounded-xl border border-[#E5A93C]/40 bg-[#E5A93C]/10 p-4 text-sm">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-[#9a6a12]">Contactos de {match.opponent} (FPF)</p>
            {match.opponent_email && (
              <a data-testid="opponent-email-link" href={`mailto:${match.opponent_email}`} className="flex items-center gap-2 font-semibold text-[#0F3875] hover:underline">
                <Mail className="h-4 w-4" /> {match.opponent_email}
              </a>
            )}
            {match.phone_contact?.phone && (
              <a data-testid="opponent-phone-link" href={`tel:${match.phone_contact.phone}`} className="mt-1 flex items-center gap-2 font-semibold text-[#0F3875] hover:underline">
                <Phone className="h-4 w-4" /> {match.phone_contact.phone}
              </a>
            )}
            {match.opponent_address && <p data-testid="opponent-address" className="mt-1 text-slate-600">{match.opponent_address}</p>}
          </div>
        )}
        {match.home_away !== "home" && <VenueLocation match={match} update={update} />}
        <FileField
          files={match.email_proof || []}
          onUpload={(f) => uploadFile("email_proof", f)}
          onRemove={(id) => removeFile("email_proof", id)}
          label="Comprovativo do email enviado (PDF ou print)"
          testid="upload-email-proof"
        />

        {/* Contacto telefónico direto (opcional) */}
        <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4" data-testid="phone-contact-box">
          <div className="mb-2 flex items-center gap-2">
            <Phone className="h-4 w-4 text-[#0F3875]" />
            <h4 className="text-sm font-bold text-slate-800">Contacto telefónico direto (opcional)</h4>
          </div>
          <p className="mb-3 text-xs text-slate-500">
            Se o contacto com o adversário também for por telefone, regista aqui quem foi contactado.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">Nome</label>
              <input data-testid="phone-name" className={inputCls} value={phone.name} onChange={(e) => setPhone({ ...phone, name: e.target.value })} placeholder="Ex.: João Ferreira" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">Cargo no clube</label>
              <input data-testid="phone-role" className={inputCls} value={phone.role} onChange={(e) => setPhone({ ...phone, role: e.target.value })} placeholder="Ex.: Team Manager" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">Telefone</label>
              <input data-testid="phone-number" type="tel" inputMode="tel" className={inputCls} value={phone.phone} onChange={(e) => setPhone({ ...phone, phone: e.target.value })} placeholder="Ex.: 912 345 678" />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={savePhone} disabled={savingPhone} data-testid="save-phone-btn" className="flex items-center gap-2 rounded-lg bg-[#E5A93C] px-4 py-2 text-sm font-bold text-[#15407A] hover:bg-[#d97706] disabled:opacity-60">
              {savingPhone ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Guardar contacto
            </button>
            {hasPhone && (
              <button onClick={clearPhone} data-testid="clear-phone-btn" className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-white">
                Remover contacto
              </button>
            )}
          </div>
        </div>
      </Section>

      {/* Received info */}
      <Section title="Informações recebidas do adversário" icon={Inbox} testid="section-received">
        <p className="mb-3 text-sm text-slate-500">Anexa o print ou PDF com as informações que o adversário enviou.</p>
        <FileField
          files={match.received_info || []}
          onUpload={(f) => uploadFile("received_info", f)}
          onRemove={(id) => removeFile("received_info", id)}
          testid="upload-received-info"
        />
      </Section>

      {/* Kit colours */}
      <Section title="Cores do equipamento" icon={Shirt} testid="section-kit">
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">{kitSides.map(kitBlock)}</div>
        <button onClick={saveKit} disabled={savingKit} data-testid="save-kit-btn" className="mt-4 flex items-center gap-2 rounded-lg bg-[#E5A93C] px-5 py-2.5 text-sm font-semibold text-[#15407A] hover:bg-[#d97706] disabled:opacity-60">
          {savingKit ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Guardar cores
        </button>
      </Section>

      {/* Convocatória */}
      <Section title="Convocatória" icon={FileText} testid="section-convocatoria">
        <p className="mb-3 text-sm text-slate-500">Anexa a convocatória fornecida pela equipa técnica (imagem ou PDF).</p>
        <FileField
          files={match.convocatoria || []}
          onUpload={(f) => uploadFile("convocatoria", f)}
          onRemove={(id) => removeFile("convocatoria", id)}
          testid="upload-convocatoria"
        />
      </Section>
    </div>
  );
}
