import { useParams } from "react-router-dom";
import AdminPromotionVideoForm from "@/components/admin/AdminPromotionVideoForm";

export default function AdminPromotionVideoFormPage() {
  const { id } = useParams();
  return <AdminPromotionVideoForm mode={id ? "edit" : "new"} videoId={id} />;
}