import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdminPage } from "@/lib/auth";
import { createAssetAction } from "@/lib/actions";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import PageHeader from "@/components/PageHeader";

export const dynamic = "force-dynamic";

const CATEGORY_SUGGESTIONS = ["Laptop", "Desktop", "Monitor", "Printer", "Server", "Network Device", "UPS", "Software Licence", "Non-IT Asset"];

export default async function NewAssetPage() {
  const user = await requireAdminPage();
  if (user.role !== "ADMIN") redirect("/assets");

  return (
    <>
      <PageHeader
        eyebrow="Assets / New asset"
        title="Register asset"
        subtitle="Enter the asset details. An asset code (AST-####) is generated automatically and the asset starts In Stock."
        actions={
          <Link className="btn" href="/assets">
            Back to assets
          </Link>
        }
      />
      <section className="panel form-panel">
        <ActionForm action={createAssetAction} className="formstack">
          <fieldset className="fset">
            <legend>Asset identification</legend>
            <div className="formgrid">
              <div className="field">
                <label htmlFor="name">Asset name <em>*</em></label>
                <input id="name" name="name" required minLength={2} maxLength={120} placeholder="e.g. Dell Latitude 5540" />
              </div>
              <div className="field">
                <label htmlFor="category">Category <em>*</em></label>
                <input id="category" name="category" required minLength={2} maxLength={80} list="categorylist" placeholder="e.g. Laptop" />
                <datalist id="categorylist">
                  {CATEGORY_SUGGESTIONS.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div className="field">
                <label htmlFor="brand">Brand</label>
                <input id="brand" name="brand" maxLength={80} placeholder="e.g. Dell" />
              </div>
              <div className="field">
                <label htmlFor="model">Model</label>
                <input id="model" name="model" maxLength={80} placeholder="e.g. Latitude 5540" />
              </div>
              <div className="field">
                <label htmlFor="serialNumber">Serial number</label>
                <input id="serialNumber" name="serialNumber" maxLength={100} placeholder="Manufacturer serial number" />
                <span className="fieldhelp">Must be unique if provided.</span>
              </div>
              <div className="field">
                <label htmlFor="location">Location <em>*</em></label>
                <input id="location" name="location" required minLength={2} maxLength={120} placeholder="e.g. Pune HQ / IT Store / Server Room" />
              </div>
            </div>
          </fieldset>

          <fieldset className="fset">
            <legend>Purchase information</legend>
            <div className="formgrid">
              <div className="field">
                <label htmlFor="purchaseDate">Purchase date</label>
                <input id="purchaseDate" name="purchaseDate" type="date" />
              </div>
              <div className="field">
                <label htmlFor="purchaseCost">Purchase cost (₹)</label>
                <input id="purchaseCost" name="purchaseCost" type="number" min="0" step="0.01" placeholder="0.00" />
              </div>
            </div>
          </fieldset>

          <fieldset className="fset">
            <legend>Additional information</legend>
            <div className="formgrid">
              <div className="field full">
                <label htmlFor="notes">Notes / condition / warranty</label>
                <textarea id="notes" name="notes" rows={3} maxLength={2000} placeholder="Warranty details, condition, supporting document references…" />
              </div>
            </div>
          </fieldset>

          <div className="formactions">
            <SubmitButton pendingText="Saving…">Register asset</SubmitButton>
            <Link className="btn" href="/assets">
              Cancel
            </Link>
          </div>
        </ActionForm>
      </section>
    </>
  );
}
