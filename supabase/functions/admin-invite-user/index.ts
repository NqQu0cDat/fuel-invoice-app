import { adminHandler } from '../_shared/admin.ts'

Deno.serve(adminHandler('admin-invite-user'))
