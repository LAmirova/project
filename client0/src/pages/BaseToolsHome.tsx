import { useNavigate } from "react-router-dom";
import { CategoryHomeTemplate } from "./_templates/CategoryHomeTemplate";
import { Button } from "@/ui";
import { useAuth } from "@/lib/auth";
import { toolsCategories } from "@/lib/mock/tools";
import { useToolsCatalog } from "@/features/tools/useToolsCatalog";

export default function BaseToolsHome() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const { query, setQuery, activeCategory, setActiveCategory, listings, loading, error } = useToolsCatalog();

  return (
    <CategoryHomeTemplate
      brandName="Бейс"
      brandSub="Tools"
      headerRight={
        <div className="flex gap-2">
          {user ? (
            <>
              <Button variant="ghost" onClick={() => navigate('/tools/my')}>Мои</Button>
              <Button variant="ghost" onClick={() => { logout(); navigate('/tools'); }}>Выйти</Button>
            </>
          ) : (
            <Button variant="ghost" onClick={() => navigate('/login')}>Войти</Button>
          )}
        </div>
      }
      categories={toolsCategories}
      query={query}
      onQueryChange={setQuery}
      activeCategory={activeCategory}
      onCategoryChange={setActiveCategory}
      listings={listings}
      loading={loading}
      error={error}
      onOpenItem={(id) => navigate(`/tools/${id}`)}
    />
  );
}
