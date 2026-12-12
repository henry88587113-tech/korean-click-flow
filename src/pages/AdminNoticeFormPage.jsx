import { useParams } from "react-router-dom";
import AdminNoticeForm from "@/components/admin/AdminNoticeForm";

export default function AdminNoticeFormPage() {
  const { id } = useParams();
  return <AdminNoticeForm mode={id ? "edit" : "new"} noticeId={id} />;
}