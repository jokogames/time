# POST /time/sync { since: 12, items: [{ uid, kind, data, at, deleted }] }
# Stores the browser's changes and answers with everything that changed since revision `since`:
# { rev: 15, items: [...] }.
class SyncController < ApplicationController
  before_action { head :unauthorized unless current_user }

  def create
    changes = params.fetch(:items, [])
    return head :unprocessable_entity unless changes.is_a?(Array) && changes.size <= Item::BATCH

    render json: current_user.exchange(params[:since].to_i, changes.map { |c| change(c) })
  rescue ActiveRecord::RecordInvalid, ArgumentError => error
    render json: { error: error.message }, status: :unprocessable_entity
  end

  private
    def change(raw)
      raise ArgumentError, "not an item" unless raw.is_a?(ActionController::Parameters)
      data = raw[:data]
      {
        uid: raw[:uid].to_s, kind: raw[:kind].to_s, at: raw[:at].to_i, deleted: raw[:deleted] == true,
        # Free-form on purpose: it is only ever given back, as JSON, to the same person.
        data: data.is_a?(ActionController::Parameters) ? data.to_unsafe_h : {}
      }
    end
end
