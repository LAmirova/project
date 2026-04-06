// src/components/deals/useSettlementActions.tsx
// Хук для выполнения действий по settlement.actions (подтверждения, отмены и т.д.).

import { useCallback, useState } from 'react';
import type { Deal, DealSettlementResponse, SettlementAction } from '../../lib/types';
import {
  ownerDecision,
  chooseSignMethod,
  downloadContract,
  manualUploadContract,
  createDealSignSession,
  handoverDecision,
  initReturn,
  confirmReturn,
  cancelDeal,
  uploadDealMedia,
  checkDealKyc,
} from '../../lib/api';

type Options = {
  deal: Deal | null;
  settlement: DealSettlementResponse | null;
  reloadSettlement: () => Promise<void>;
};

export function useSettlementActions({ deal, settlement, reloadSettlement }: Options) {
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  const handleAction = useCallback(
    async (action: SettlementAction) => {
      if (!deal || !settlement) return;

      const dealId = deal.id;
      const role = settlement.role as 'owner' | 'renter' | 'admin' | string;

      async function pickSingleFile(accept?: string): Promise<File | null> {
        return new Promise((resolve) => {
          const input = document.createElement('input');
          input.type = 'file';
          if (accept) input.accept = accept;
          input.addEventListener('change', () => {
            const file = input.files?.[0] ?? null;
            resolve(file);
          });
          input.click();
        });
      }

      async function pickMultipleFiles(accept?: string): Promise<File[]> {
        return new Promise((resolve) => {
          const input = document.createElement('input');
          input.type = 'file';
          input.multiple = true;
          if (accept) input.accept = accept;
          input.addEventListener('change', () => {
            const files = input.files ? Array.from(input.files) : [];
            resolve(files);
          });
          input.click();
        });
      }

      setPendingKey(action.key);
      try {
        switch (action.key) {
          /** --------------------  /   -------------------- */
          case 'owner_accept':
            await ownerDecision(dealId, true);
            break;

          case 'owner_decline':
            await ownerDecision(dealId, false);
            break;

          case 'cancel': {
            const reason = window.prompt('   ')?.trim();
            if (!reason) {
              alert('     .');
              setPendingKey(null);
              return;
            }
            await cancelDeal(dealId, reason);
            break;
          }

          /** ---------------------------- KYC /  ---------------------------- */
          case 'check_kyc': {
            try {
              await checkDealKyc(dealId);
            } catch (e: any) {
              const meta = e?.meta || e?.response?.data;
              //    detail   passport_incomplete
              const detail = meta?.detail ?? meta;
              if (detail && detail.code === 'passport_incomplete') {
                const parts: string[] = [];
                if (detail.owner_complete === false) {
                  parts.push(' ');
                }
                if (detail.renter_complete === false) {
                  parts.push(' ');
                }
                const who = parts.length > 0 ? parts.join('  ') : '   ';
                alert(`    ${who}. ` + `      .`);
                setPendingKey(null);
                return;
              }
              throw e;
            }
            break;
          }

          /** -------------------------  /  ------------------------ */
          case 'download_contract':
          case 'allow_download_contract':
            downloadContract(dealId);
            // settlement
            setPendingKey(null);
            return;

          case 'choose_sign_manual':
            await chooseSignMethod(dealId, 'manual');
            break;

          case 'choose_sign_pep':
          case 'choose_sign_edo':
            await chooseSignMethod(dealId, 'edo');
            break;

          //     upload_signed
          case 'upload_manual_contract':
          case 'upload_signed': {
            const file = await pickSingleFile('.pdf,image/*');
            if (!file) {
              setPendingKey(null);
              return;
            }
            await manualUploadContract(dealId, file);
            break;
          }

          //     sign_sms
          case 'create_sms_sign_session':
          case 'sign_sms': {
            const session = await createDealSignSession(
              dealId,
              role === 'owner' || role === 'renter' ? role : 'renter',
            );
            if (session?.public_url && typeof window !== 'undefined') {
              window.open(session.public_url, '_blank', 'noopener');
            }
            // settlement   ,
            break;
          }

          /** -------------------------------  ------------------------------- */
          case 'handover_ok':
            await handoverDecision(dealId, { status: 'ok' });
            break;

          case 'handover_issues': {
            const comment = window.prompt('  /  ()')?.trim() || undefined;
            await handoverDecision(dealId, {
              status: 'issues',
              comment,
            });
            break;
          }

          case 'handover_decline': {
            const comment = window.prompt('      ()')?.trim() || undefined;
            await handoverDecision(dealId, {
              status: 'decline',
              comment,
            });
            break;
          }

          case 'handover_upload_photos': {
            const files = await pickMultipleFiles('image/*');
            if (!files.length) {
              setPendingKey(null);
              return;
            }
            await uploadDealMedia(dealId, 'handover', files);
            break;
          }

          /** -------------------------------  ------------------------------- */
          case 'start_return':
            await initReturn(dealId);
            break;

          //      confirm_return
          case 'confirm_return':
          case 'confirm_return_ok':
            await confirmReturn(dealId, { status: 'ok' });
            break;

          case 'confirm_return_issues': {
            const comment = window.prompt('    ()')?.trim() || undefined;
            await confirmReturn(dealId, { status: 'issues', comment });
            break;
          }

          case 'return_upload_photos': {
            const files = await pickMultipleFiles('image/*');
            if (!files.length) {
              setPendingKey(null);
              return;
            }
            await uploadDealMedia(dealId, 'return', files);
            break;
          }

          /** ---------------------------   -------------------------- */
          default:
            console.warn('Unknown settlement action', action);
            setPendingKey(null);
            return;
        }

        //   state-changing    settlement
        await reloadSettlement();
      } catch (e: any) {
        console.error(e);
        const meta = e?.meta || e?.response?.data;
        const msg = meta?.detail || meta?.error || meta?.message || e?.message || ' ,   .';
        alert(typeof msg === 'string' ? msg : JSON.stringify(msg));
      } finally {
        setPendingKey(null);
      }
    },
    [deal, settlement, reloadSettlement],
  );

  return { handleAction, pendingKey };
}
