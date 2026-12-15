class NowController < ActionController::Base
  def show
    response.headers["Cache-Control"] = "no-store"
    render json: { now: (Time.now.to_f * 1000).round(1) }
  end
end
