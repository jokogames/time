class CreateUsersAndItems < ActiveRecord::Migration[8.1]
  def change
    create_table :users do |t|
      t.string :sub, null: false, index: { unique: true }
      t.string :username, null: false
      t.integer :rev, null: false, default: 0
      t.timestamps
    end

    create_table :items do |t|
      t.references :user, null: false, foreign_key: true, index: false
      t.string :uid, null: false
      t.string :kind, null: false
      t.json :data, null: false, default: {}
      t.bigint :at, null: false
      t.boolean :deleted, null: false, default: false
      t.integer :rev, null: false
      t.index %i[user_id uid], unique: true
      t.index %i[user_id rev]
    end
  end
end
