import {Migration} from '@medusajs/framework/mikro-orm/migrations';
export class Migration20260909210000 extends Migration {
 async up():Promise<void>{this.addSql('create unique index hall_notification_event_identity on hall_notification(event_key);');}
 async down():Promise<void>{this.addSql('drop index hall_notification_event_identity;');}
}
