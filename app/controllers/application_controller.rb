class ApplicationController < ActionController::Base
  include Localized

  allow_browser versions: :modern
  stale_when_importmap_changes

  helper_method :current_user

  private
    def current_user
      @current_user ||= User.find_by(id: session[:user_id]) if session[:user_id]
    end
end
