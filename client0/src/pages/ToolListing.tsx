import { useNavigate, useParams } from "react-router-dom";
import { CategoryItemTemplate } from "./_templates/CategoryItemTemplate";
import { useToolListing } from "@/features/tools/useToolListing";

export default function ToolListing() {
  const navigate = useNavigate();
  const { id } = useParams();

  const { item, loading, error, openChat, actionLoading, actionError } = useToolListing(id);

  return (
    <CategoryItemTemplate
      brandName="Бейс"
      brandSub="Tools"
      onBack={() => navigate("/tools")}
      item={item ?? undefined}
      loading={loading}
      error={error}
      primaryBusy={actionLoading}
      primaryError={actionError}
      onContact={async () => {
        const chatId = await openChat();
        navigate(`/messages/${chatId}`);
      }}
    />
  );
}
