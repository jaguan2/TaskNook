"""add saved room designs

Revision ID: 0a61b2c3d4e5
Revises: 8c2f10a94d63
"""
from alembic import op
import sqlalchemy as sa

revision = "0a61b2c3d4e5"
down_revision = "8c2f10a94d63"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("user") as batch_op:
        batch_op.add_column(sa.Column("room_designs", sa.Text(), nullable=True))


def downgrade():
    with op.batch_alter_table("user") as batch_op:
        batch_op.drop_column("room_designs")
