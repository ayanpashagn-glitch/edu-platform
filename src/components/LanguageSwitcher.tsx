import { useTranslation } from "react-i18next";
import { Languages } from "lucide-react";
import { Button } from "./ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";

export const LanguageSwitcher = () => {
  const { i18n, t } = useTranslation();
  const set = (lng: string) => i18n.changeLanguage(lng);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-2" title={t("common.language")}>
          <Languages className="h-4 w-4" />
          <span className="text-xs font-medium uppercase">{i18n.language === "te" ? "తె" : "EN"}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => set("en")}>{t("common.english")}</DropdownMenuItem>
        <DropdownMenuItem onClick={() => set("te")}>{t("common.telugu")}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
