import PaymentStatus from '../../../components/payment-status';
export default async function Page({params}:{params:Promise<{id:string}>}){return <PaymentStatus id={(await params).id}/>;}
