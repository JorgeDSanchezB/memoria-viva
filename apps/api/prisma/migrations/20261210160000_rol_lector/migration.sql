-- Rol de solo lectura para dar acceso a un familiar sin permiso de cambiar nada.

ALTER TYPE "RolFamiliar" ADD VALUE IF NOT EXISTS 'lector';
